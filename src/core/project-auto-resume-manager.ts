// Project Auto-Resume Manager - Gestione auto-resume per progetto
import { ProjectContext } from './project-detector';

export interface ResumeState {
  projectPath: string;
  lastActiveTask: string;
  lastActiveBranch: string;
  sessionStartTime: Date;
  lastActivityTime: Date;
  taskHistory: TaskHistoryEntry[];
  contextSnapshot: ContextSnapshot;
  autoResumeEnabled: boolean;
  nextResumeTime?: Date;
  resumeReason?: string;
}

export interface TaskHistoryEntry {
  taskId: string;
  description: string;
  startTime: Date;
  endTime?: Date;
  status: 'active' | 'completed' | 'paused' | 'failed';
  agentUsed?: string;
  tokensUsed?: number;
  notes?: string;
}

export interface ContextSnapshot {
  projectType: string;
  activeFiles: string[];
  gitStatus: string;
  environmentVariables: Record<string, string>;
  dependencies: string[];
  lastCommit: string;
  workingDirectory: string;
}

export interface ResumeConfig {
  enabled: boolean;
  maxInactivityHours: number;
  autoSaveInterval: number; // minutes
  maxResumeAttempts: number;
  resumeDelayMinutes: number;
  notificationEnabled: boolean;
}

export class ProjectAutoResumeManager {
  private logger = console; // TODO: Replace with proper logger
  private resumeStates: Map<string, ResumeState> = new Map();
  private config: ResumeConfig = {
    enabled: true,
    maxInactivityHours: 5,
    autoSaveInterval: 15,
    maxResumeAttempts: 3,
    resumeDelayMinutes: 5,
    notificationEnabled: true
  };

  async initializeProject(context: ProjectContext): Promise<void> {
    try {
      this.logger.log(`🔄 Initializing auto-resume for project: ${context.projectPath}`);
      
      // Load existing state or create new
      const resumeState = await this.loadResumeState(context.projectPath) || 
                         await this.createNewResumeState(context);
      
      // Save state
      await this.saveResumeState(resumeState);
      
      // Start auto-save timer
      this.startAutoSaveTimer(context.projectPath);
      
      this.logger.log(`✅ Auto-resume initialized for project: ${context.projectPath}`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to initialize auto-resume: ${error}`);
      throw error;
    }
  }

  async updateTaskActivity(
    projectPath: string,
    taskId: string,
    description: string,
    agentUsed?: string,
    tokensUsed?: number
  ): Promise<void> {
    
    try {
      const resumeState = this.resumeStates.get(projectPath);
      if (!resumeState) {
        this.logger.warn(`⚠️ No resume state found for project: ${projectPath}`);
        return;
      }
      
      // Update last activity
      resumeState.lastActivityTime = new Date();
      resumeState.lastActiveTask = taskId;
      
      // Add or update task history
      const existingTask = resumeState.taskHistory.find(t => t.taskId === taskId);
      if (existingTask) {
        existingTask.endTime = new Date();
        existingTask.status = 'active';
        existingTask.agentUsed = agentUsed;
        existingTask.tokensUsed = tokensUsed;
      } else {
        resumeState.taskHistory.push({
          taskId,
          description,
          startTime: new Date(),
          status: 'active',
          agentUsed,
          tokensUsed
        });
      }
      
      // Update context snapshot
      await this.updateContextSnapshot(resumeState);
      
      // Save state
      await this.saveResumeState(resumeState);
      
      this.logger.log(`📝 Task activity updated: ${taskId} in ${projectPath}`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to update task activity: ${error}`);
    }
  }

  async pauseProject(projectPath: string, reason: string): Promise<void> {
    try {
      const resumeState = this.resumeStates.get(projectPath);
      if (!resumeState) {
        this.logger.warn(`⚠️ No resume state found for project: ${projectPath}`);
        return;
      }
      
      // Mark current task as paused
      const activeTask = resumeState.taskHistory.find(t => t.status === 'active');
      if (activeTask) {
        activeTask.status = 'paused';
        activeTask.endTime = new Date();
        activeTask.notes = reason;
      }
      
      // Set resume time
      resumeState.nextResumeTime = new Date(Date.now() + this.config.resumeDelayMinutes * 60 * 1000);
      resumeState.resumeReason = reason;
      
      // Save state
      await this.saveResumeState(resumeState);
      
      this.logger.log(`⏸️ Project paused: ${projectPath} (reason: ${reason})`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to pause project: ${error}`);
    }
  }

  async resumeProject(projectPath: string): Promise<ResumeState | null> {
    try {
      this.logger.log(`▶️ Attempting to resume project: ${projectPath}`);
      
      const resumeState = this.resumeStates.get(projectPath);
      if (!resumeState) {
        this.logger.warn(`⚠️ No resume state found for project: ${projectPath}`);
        return null;
      }
      
      // Check if resume is needed
      if (!this.shouldResume(resumeState)) {
        this.logger.log(`ℹ️ Resume not needed for project: ${projectPath}`);
        return null;
      }
      
      // Update context snapshot
      await this.updateContextSnapshot(resumeState);
      
      // Clear resume time
      resumeState.nextResumeTime = undefined;
      resumeState.resumeReason = undefined;
      
      // Save state
      await this.saveResumeState(resumeState);
      
      this.logger.log(`✅ Project resumed: ${projectPath}`);
      return resumeState;
      
    } catch (error) {
      this.logger.error(`❌ Failed to resume project: ${error}`);
      return null;
    }
  }

  async getResumeState(projectPath: string): Promise<ResumeState | null> {
    return this.resumeStates.get(projectPath) || null;
  }

  async getAllResumeStates(): Promise<Map<string, ResumeState>> {
    return new Map(this.resumeStates);
  }

  async getProjectsNeedingResume(): Promise<Array<{ projectPath: string; resumeState: ResumeState; reason: string }>> {
    const projects: Array<{ projectPath: string; resumeState: ResumeState; reason: string }> = [];
    
    for (const [projectPath, resumeState] of this.resumeStates) {
      if (this.shouldResume(resumeState)) {
        const reason = this.getResumeReason(resumeState);
        projects.push({ projectPath, resumeState, reason });
      }
    }
    
    return projects;
  }

  private async createNewResumeState(context: ProjectContext): Promise<ResumeState> {
    const contextSnapshot = await this.createContextSnapshot(context);
    
    return {
      projectPath: context.projectPath,
      lastActiveTask: '',
      lastActiveBranch: await this.getCurrentBranch(context.projectPath),
      sessionStartTime: new Date(),
      lastActivityTime: new Date(),
      taskHistory: [],
      contextSnapshot,
      autoResumeEnabled: this.config.enabled,
      nextResumeTime: undefined,
      resumeReason: undefined
    };
  }

  private async loadResumeState(projectPath: string): Promise<ResumeState | null> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const statePath = path.join(projectPath, '.ctir', 'auto-resume', 'state.json');
      const stateData = await fs.readFile(statePath, 'utf-8');
      
      const state = JSON.parse(stateData);
      
      // Convert date strings back to Date objects
      state.sessionStartTime = new Date(state.sessionStartTime);
      state.lastActivityTime = new Date(state.lastActivityTime);
      state.taskHistory = state.taskHistory.map((task: any) => ({
        ...task,
        startTime: new Date(task.startTime),
        endTime: task.endTime ? new Date(task.endTime) : undefined
      }));
      state.nextResumeTime = state.nextResumeTime ? new Date(state.nextResumeTime) : undefined;
      
      return state;
      
    } catch (error) {
      this.logger.log(`📁 No existing resume state found for: ${projectPath}`);
      return null;
    }
  }

  private async saveResumeState(resumeState: ResumeState): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const statePath = path.join(resumeState.projectPath, '.ctir', 'auto-resume', 'state.json');
      
      // Ensure directory exists
      await fs.mkdir(path.dirname(statePath), { recursive: true });
      
      // Save state
      await fs.writeFile(statePath, JSON.stringify(resumeState, null, 2));
      
      // Update in-memory state
      this.resumeStates.set(resumeState.projectPath, resumeState);
      
    } catch (error) {
      this.logger.error(`❌ Failed to save resume state: ${error}`);
      throw error;
    }
  }

  private async createContextSnapshot(context: ProjectContext): Promise<ContextSnapshot> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      // Get active files (recently modified)
      const activeFiles = await this.getActiveFiles(context.projectPath);
      
      // Get git status
      const gitStatus = await this.getGitStatus(context.projectPath);
      
      // Get environment variables
      const environmentVariables = { ...process.env };
      
      // Get last commit
      const lastCommit = await this.getLastCommit(context.projectPath);
      
      return {
        projectType: context.projectType,
        activeFiles,
        gitStatus,
        environmentVariables,
        dependencies: context.dependencies,
        lastCommit,
        workingDirectory: context.projectPath
      };
      
    } catch (error) {
      this.logger.error(`❌ Failed to create context snapshot: ${error}`);
      return {
        projectType: context.projectType,
        activeFiles: [],
        gitStatus: 'unknown',
        environmentVariables: {},
        dependencies: context.dependencies,
        lastCommit: 'unknown',
        workingDirectory: context.projectPath
      };
    }
  }

  private async updateContextSnapshot(resumeState: ResumeState): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      // Get current context
      const currentContext = await this.createContextSnapshot({
        projectPath: resumeState.projectPath,
        projectType: resumeState.contextSnapshot.projectType,
        mainLanguage: 'unknown',
        dependencies: resumeState.contextSnapshot.dependencies,
        ccSessionsPath: '',
        ctirConfigPath: '',
        isVenvActive: false
      });
      
      // Update snapshot
      resumeState.contextSnapshot = currentContext;
      
    } catch (error) {
      this.logger.error(`❌ Failed to update context snapshot: ${error}`);
    }
  }

  private shouldResume(resumeState: ResumeState): boolean {
    if (!resumeState.autoResumeEnabled) {
      return false;
    }
    
    // Check if there's a scheduled resume time
    if (resumeState.nextResumeTime && resumeState.nextResumeTime <= new Date()) {
      return true;
    }
    
    // Check inactivity timeout
    const inactivityHours = (Date.now() - resumeState.lastActivityTime.getTime()) / (1000 * 60 * 60);
    if (inactivityHours >= this.config.maxInactivityHours) {
      return true;
    }
    
    return false;
  }

  private getResumeReason(resumeState: ResumeState): string {
    if (resumeState.resumeReason) {
      return resumeState.resumeReason;
    }
    
    const inactivityHours = (Date.now() - resumeState.lastActivityTime.getTime()) / (1000 * 60 * 60);
    if (inactivityHours >= this.config.maxInactivityHours) {
      return `Inactivity timeout (${inactivityHours.toFixed(1)} hours)`;
    }
    
    return 'Scheduled resume';
  }

  private startAutoSaveTimer(projectPath: string): void {
    setInterval(async () => {
      try {
        const resumeState = this.resumeStates.get(projectPath);
        if (resumeState) {
          await this.updateContextSnapshot(resumeState);
          await this.saveResumeState(resumeState);
        }
      } catch (error) {
        this.logger.error(`❌ Auto-save failed for ${projectPath}: ${error}`);
      }
    }, this.config.autoSaveInterval * 60 * 1000);
  }

  private async getCurrentBranch(projectPath: string): Promise<string> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const { stdout } = await execAsync('git branch --show-current', { cwd: projectPath });
      return stdout.trim();
    } catch {
      return 'unknown';
    }
  }

  private async getActiveFiles(projectPath: string): Promise<string[]> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      // Get recently modified files (last 24 hours)
      const files: string[] = [];
      const walkDir = async (dir: string) => {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          
          if (entry.isDirectory() && !entry.name.startsWith('.') && entry.name !== 'node_modules') {
            await walkDir(fullPath);
          } else if (entry.isFile()) {
            const stats = await fs.stat(fullPath);
            const hoursSinceModified = (Date.now() - stats.mtime.getTime()) / (1000 * 60 * 60);
            
            if (hoursSinceModified < 24) {
              files.push(path.relative(projectPath, fullPath));
            }
          }
        }
      };
      
      await walkDir(projectPath);
      return files.slice(0, 20); // Limit to 20 most recent files
      
    } catch {
      return [];
    }
  }

  private async getGitStatus(projectPath: string): Promise<string> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const { stdout } = await execAsync('git status --porcelain', { cwd: projectPath });
      return stdout.trim();
    } catch {
      return 'unknown';
    }
  }

  private async getLastCommit(projectPath: string): Promise<string> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const { stdout } = await execAsync('git log -1 --oneline', { cwd: projectPath });
      return stdout.trim();
    } catch {
      return 'unknown';
    }
  }

  updateConfig(config: Partial<ResumeConfig>): void {
    this.config = { ...this.config, ...config };
  }

  getConfig(): ResumeConfig {
    return { ...this.config };
  }

  async exportResumeState(projectPath: string): Promise<string> {
    const resumeState = this.resumeStates.get(projectPath);
    if (!resumeState) {
      throw new Error(`No resume state found for project: ${projectPath}`);
    }
    
    return JSON.stringify(resumeState, null, 2);
  }

  async importResumeState(projectPath: string, stateData: string): Promise<void> {
    try {
      const state = JSON.parse(stateData);
      
      // Convert date strings back to Date objects
      state.sessionStartTime = new Date(state.sessionStartTime);
      state.lastActivityTime = new Date(state.lastActivityTime);
      state.taskHistory = state.taskHistory.map((task: any) => ({
        ...task,
        startTime: new Date(task.startTime),
        endTime: task.endTime ? new Date(task.endTime) : undefined
      }));
      state.nextResumeTime = state.nextResumeTime ? new Date(state.nextResumeTime) : undefined;
      
      await this.saveResumeState(state);
      
      this.logger.log(`✅ Resume state imported for project: ${projectPath}`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to import resume state: ${error}`);
      throw error;
    }
  }
}
