// Multi-Project Manager - Gestione di più progetti contemporaneamente
import { ProjectContext } from './project-detector';
import { CCSessionsSetup } from './cc-sessions-setup';
import { PythonVenvManager } from './python-venv-manager';

export interface ActiveProject {
  context: ProjectContext;
  isActive: boolean;
  lastAccessed: Date;
  sessionId?: string;
}

export class MultiProjectManager {
  private activeProjects: Map<string, ActiveProject> = new Map();
  private currentProject: string | null = null;
  private logger = console; // TODO: Replace with proper logger
  private ccSessionsSetup = new CCSessionsSetup();
  private venvManager = new PythonVenvManager();

  async registerProject(projectPath: string): Promise<boolean> {
    try {
      this.logger.log(`📁 Registering project: ${projectPath}`);
      
      // Detect project context
      const { CTIRProjectDetector } = await import('./project-detector');
      const detector = new CTIRProjectDetector();
      const context = await detector.detectProjectContext(projectPath);
      
      // Setup project
      await this.setupProject(context);
      
      // Register project
      const activeProject: ActiveProject = {
        context,
        isActive: false,
        lastAccessed: new Date()
      };
      
      this.activeProjects.set(projectPath, activeProject);
      
      this.logger.log(`✅ Project registered: ${projectPath}`);
      return true;
    } catch (error) {
      this.logger.error(`❌ Failed to register project: ${error}`);
      return false;
    }
  }

  async switchToProject(projectPath: string): Promise<boolean> {
    try {
      const project = this.activeProjects.get(projectPath);
      if (!project) {
        this.logger.error(`❌ Project not registered: ${projectPath}`);
        return false;
      }

      // Deactivate current project
      if (this.currentProject) {
        await this.deactivateProject(this.currentProject);
      }

      // Activate new project
      await this.activateProject(projectPath);
      
      this.currentProject = projectPath;
      project.isActive = true;
      project.lastAccessed = new Date();
      
      this.logger.log(`✅ Switched to project: ${projectPath}`);
      return true;
    } catch (error) {
      this.logger.error(`❌ Failed to switch to project: ${error}`);
      return false;
    }
  }

  async getActiveProject(): Promise<ProjectContext | null> {
    if (!this.currentProject) {
      return null;
    }

    const project = this.activeProjects.get(this.currentProject);
    return project ? project.context : null;
  }

  async listProjects(): Promise<Array<{ path: string; context: ProjectContext; isActive: boolean }>> {
    return Array.from(this.activeProjects.entries()).map(([path, project]) => ({
      path,
      context: project.context,
      isActive: project.isActive
    }));
  }

  async removeProject(projectPath: string): Promise<boolean> {
    try {
      const project = this.activeProjects.get(projectPath);
      if (!project) {
        this.logger.error(`❌ Project not registered: ${projectPath}`);
        return false;
      }

      // Deactivate if currently active
      if (project.isActive) {
        await this.deactivateProject(projectPath);
        this.currentProject = null;
      }

      // Remove from registry
      this.activeProjects.delete(projectPath);
      
      this.logger.log(`✅ Project removed: ${projectPath}`);
      return true;
    } catch (error) {
      this.logger.error(`❌ Failed to remove project: ${error}`);
      return false;
    }
  }

  async getProjectStatus(projectPath: string): Promise<{
    isRegistered: boolean;
    isActive: boolean;
    context?: ProjectContext;
    lastAccessed?: Date;
  }> {
    const project = this.activeProjects.get(projectPath);
    
    if (!project) {
      return {
        isRegistered: false,
        isActive: false
      };
    }

    return {
      isRegistered: true,
      isActive: project.isActive,
      context: project.context,
      lastAccessed: project.lastAccessed
    };
  }

  private async setupProject(context: ProjectContext): Promise<void> {
    try {
      // Setup cc-sessions
      await this.ccSessionsSetup.setupCCSessions(context);
      
      // Setup Python venv if applicable
      if (context.projectType === 'python') {
        const pythonContext = context as any; // Type assertion
        if (pythonContext.venvPath) {
          await this.venvManager.activateVenv(pythonContext);
          await this.venvManager.installCTIRDependencies(pythonContext);
        }
      }
      
      this.logger.log(`✅ Project setup completed: ${context.projectPath}`);
    } catch (error) {
      this.logger.error(`❌ Failed to setup project: ${error}`);
      throw error;
    }
  }

  private async activateProject(projectPath: string): Promise<void> {
    const project = this.activeProjects.get(projectPath);
    if (!project) {
      throw new Error(`Project not found: ${projectPath}`);
    }

    try {
      // Change to project directory
      process.chdir(projectPath);
      
      // Activate Python venv if applicable
      if (project.context.projectType === 'python') {
        const pythonContext = project.context as any; // Type assertion
        if (pythonContext.venvPath) {
          await this.venvManager.activateVenv(pythonContext);
        }
      }
      
      // Set environment variables
      process.env.CTIR_PROJECT_PATH = projectPath;
      process.env.CTIR_PROJECT_TYPE = project.context.projectType;
      
      this.logger.log(`✅ Project activated: ${projectPath}`);
    } catch (error) {
      this.logger.error(`❌ Failed to activate project: ${error}`);
      throw error;
    }
  }

  private async deactivateProject(projectPath: string): Promise<void> {
    const project = this.activeProjects.get(projectPath);
    if (!project) {
      return;
    }

    try {
      // Deactivate Python venv if applicable
      if (project.context.projectType === 'python') {
        await this.venvManager.deactivateVenv();
      }
      
      // Clear environment variables
      delete process.env.CTIR_PROJECT_PATH;
      delete process.env.CTIR_PROJECT_TYPE;
      
      project.isActive = false;
      
      this.logger.log(`✅ Project deactivated: ${projectPath}`);
    } catch (error) {
      this.logger.error(`❌ Failed to deactivate project: ${error}`);
      throw error;
    }
  }

  async saveProjectRegistry(): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      const os = await import('os');

      const registryPath = path.join(os.homedir(), '.ctir', 'projects.json');
      
      // Ensure directory exists
      await fs.mkdir(path.dirname(registryPath), { recursive: true });
      
      // Save registry
      const registry = {
        currentProject: this.currentProject,
        projects: Array.from(this.activeProjects.entries()).map(([path, project]) => ({
          path,
          context: project.context,
          lastAccessed: project.lastAccessed.toISOString()
        }))
      };
      
      await fs.writeFile(registryPath, JSON.stringify(registry, null, 2));
      
      this.logger.log('💾 Project registry saved');
    } catch (error) {
      this.logger.error(`❌ Failed to save project registry: ${error}`);
    }
  }

  async loadProjectRegistry(): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      const os = await import('os');

      const registryPath = path.join(os.homedir(), '.ctir', 'projects.json');
      
      const registryData = await fs.readFile(registryPath, 'utf-8');
      const registry = JSON.parse(registryData);
      
      // Restore projects
      for (const projectData of registry.projects) {
        const activeProject: ActiveProject = {
          context: projectData.context,
          isActive: false,
          lastAccessed: new Date(projectData.lastAccessed)
        };
        
        this.activeProjects.set(projectData.path, activeProject);
      }
      
      // Restore current project
      if (registry.currentProject) {
        await this.switchToProject(registry.currentProject);
      }
      
      this.logger.log('📁 Project registry loaded');
    } catch (error) {
      // Registry file might not exist, that's ok
      this.logger.log('📁 No project registry found, starting fresh');
    }
  }
}
