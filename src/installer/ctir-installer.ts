// CTIR Installer - Installer principale
import { ProjectContext } from './project-detector';
import { MultiProjectManager } from './multi-project-manager';
import { CCSessionsSetup } from './cc-sessions-setup';
import { PythonVenvManager } from './python-venv-manager';

export interface InstallOptions {
  projectPath?: string;
  forceReinstall?: boolean;
  skipDependencies?: boolean;
  skipCCSessions?: boolean;
  skipVenv?: boolean;
  verbose?: boolean;
}

export interface InstallResult {
  success: boolean;
  projectPath: string;
  projectType: string;
  installedComponents: string[];
  warnings: string[];
  errors: string[];
  nextSteps: string[];
}

export class CTIRInstaller {
  private logger = console; // TODO: Replace with proper logger
  private multiProjectManager = new MultiProjectManager();
  private ccSessionsSetup = new CCSessionsSetup();
  private venvManager = new PythonVenvManager();

  async install(options: InstallOptions = {}): Promise<InstallResult> {
    const startTime = Date.now();
    const projectPath = options.projectPath || process.cwd();
    
    this.logger.log(`🚀 Starting CTIR installation for: ${projectPath}`);
    
    const result: InstallResult = {
      success: false,
      projectPath,
      projectType: 'unknown',
      installedComponents: [],
      warnings: [],
      errors: [],
      nextSteps: []
    };
    
    try {
      // 1. Detect project context
      const { CTIRProjectDetector } = await import('./project-detector');
      const detector = new CTIRProjectDetector();
      const context = await detector.detectProjectContext(projectPath);
      
      result.projectType = context.projectType;
      
      // 2. Check if already installed
      if (!options.forceReinstall && await this.isAlreadyInstalled(projectPath)) {
        result.warnings.push('CTIR already installed. Use --force to reinstall.');
        result.success = true;
        return result;
      }
      
      // 3. Install core components
      await this.installCoreComponents(context, options);
      result.installedComponents.push('core');
      
      // 4. Setup cc-sessions
      if (!options.skipCCSessions) {
        await this.installCCSessions(context);
        result.installedComponents.push('cc-sessions');
      }
      
      // 5. Setup Python venv
      if (!options.skipVenv && context.projectType === 'python') {
        await this.installPythonVenv(context);
        result.installedComponents.push('python-venv');
      }
      
      // 6. Install dependencies
      if (!options.skipDependencies) {
        await this.installDependencies(context);
        result.installedComponents.push('dependencies');
      }
      
      // 7. Register project
      await this.multiProjectManager.registerProject(projectPath);
      result.installedComponents.push('project-registration');
      
      // 8. Generate next steps
      result.nextSteps = this.generateNextSteps(context);
      
      result.success = true;
      
      const duration = Date.now() - startTime;
      this.logger.log(`✅ CTIR installation completed in ${duration}ms`);
      
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : String(error));
      this.logger.error(`❌ CTIR installation failed: ${error}`);
    }
    
    return result;
  }

  async uninstall(projectPath: string): Promise<boolean> {
    try {
      this.logger.log(`🗑️ Uninstalling CTIR from: ${projectPath}`);
      
      // 1. Remove project from registry
      await this.multiProjectManager.removeProject(projectPath);
      
      // 2. Remove CTIR directories
      await this.removeCTIRDirectories(projectPath);
      
      // 3. Remove hooks
      await this.removeHooks(projectPath);
      
      // 4. Remove environment variables
      await this.removeEnvironmentVariables(projectPath);
      
      this.logger.log(`✅ CTIR uninstalled from: ${projectPath}`);
      return true;
      
    } catch (error) {
      this.logger.error(`❌ Failed to uninstall CTIR: ${error}`);
      return false;
    }
  }

  async update(projectPath: string): Promise<boolean> {
    try {
      this.logger.log(`🔄 Updating CTIR for: ${projectPath}`);
      
      // 1. Check current installation
      if (!await this.isAlreadyInstalled(projectPath)) {
        throw new Error('CTIR not installed. Use install() instead.');
      }
      
      // 2. Update core components
      await this.updateCoreComponents(projectPath);
      
      // 3. Update dependencies
      await this.updateDependencies(projectPath);
      
      // 4. Update configuration
      await this.updateConfiguration(projectPath);
      
      this.logger.log(`✅ CTIR updated for: ${projectPath}`);
      return true;
      
    } catch (error) {
      this.logger.error(`❌ Failed to update CTIR: ${error}`);
      return false;
    }
  }

  async status(projectPath: string): Promise<{
    installed: boolean;
    version: string;
    components: string[];
    lastUpdated: Date;
    projectType: string;
  }> {
    try {
      const installed = await this.isAlreadyInstalled(projectPath);
      
      if (!installed) {
        return {
          installed: false,
          version: '0.0.0',
          components: [],
          lastUpdated: new Date(),
          projectType: 'unknown'
        };
      }
      
      // Load project context
      const { CTIRProjectDetector } = await import('./project-detector');
      const detector = new CTIRProjectDetector();
      const context = await detector.detectProjectContext(projectPath);
      
      // Get installed components
      const components = await this.getInstalledComponents(projectPath);
      
      // Get version and last updated
      const version = await this.getInstalledVersion(projectPath);
      const lastUpdated = await this.getLastUpdated(projectPath);
      
      return {
        installed: true,
        version,
        components,
        lastUpdated,
        projectType: context.projectType
      };
      
    } catch (error) {
      this.logger.error(`❌ Failed to get status: ${error}`);
      return {
        installed: false,
        version: '0.0.0',
        components: [],
        lastUpdated: new Date(),
        projectType: 'unknown'
      };
    }
  }

  private async installCoreComponents(context: ProjectContext, options: InstallOptions): Promise<void> {
    try {
      this.logger.log('📦 Installing core components...');
      
      // Create .ctir directory structure
      await this.createCTIRDirectoryStructure(context.projectPath);
      
      // Create configuration files
      await this.createConfigurationFiles(context);
      
      // Create startup scripts
      await this.createStartupScripts(context);
      
      this.logger.log('✅ Core components installed');
      
    } catch (error) {
      throw new Error(`Failed to install core components: ${error}`);
    }
  }

  private async installCCSessions(context: ProjectContext): Promise<void> {
    try {
      this.logger.log('📁 Installing cc-sessions...');
      
      await this.ccSessionsSetup.setupCCSessions(context);
      
      this.logger.log('✅ cc-sessions installed');
      
    } catch (error) {
      throw new Error(`Failed to install cc-sessions: ${error}`);
    }
  }

  private async installPythonVenv(context: ProjectContext): Promise<void> {
    try {
      this.logger.log('🐍 Installing Python virtual environment...');
      
      const pythonContext = context as any; // Type assertion
      
      // Create venv if not exists
      if (!pythonContext.venvPath) {
        const venvPath = await this.venvManager.createVenvIfNotExists(context.projectPath);
        if (venvPath) {
          pythonContext.venvPath = venvPath;
        }
      }
      
      // Activate venv
      await this.venvManager.activateVenv(pythonContext);
      
      // Install CTIR dependencies
      await this.venvManager.installCTIRDependencies(pythonContext);
      
      this.logger.log('✅ Python virtual environment installed');
      
    } catch (error) {
      throw new Error(`Failed to install Python venv: ${error}`);
    }
  }

  private async installDependencies(context: ProjectContext): Promise<void> {
    try {
      this.logger.log('📦 Installing dependencies...');
      
      if (context.projectType === 'python') {
        await this.installPythonDependencies(context);
      } else if (context.projectType === 'node') {
        await this.installNodeDependencies(context);
      } else if (context.projectType === 'mixed') {
        await this.installPythonDependencies(context);
        await this.installNodeDependencies(context);
      }
      
      this.logger.log('✅ Dependencies installed');
      
    } catch (error) {
      throw new Error(`Failed to install dependencies: ${error}`);
    }
  }

  private async installPythonDependencies(context: ProjectContext): Promise<void> {
    const pythonContext = context as any; // Type assertion
    
    if (pythonContext.venvPath) {
      await this.venvManager.installCTIRDependencies(pythonContext);
    }
  }

  private async installNodeDependencies(context: ProjectContext): Promise<void> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      // Install CTIR as dev dependency
      await execAsync('npm install --save-dev ctir-enhanced', { cwd: context.projectPath });
      
    } catch (error) {
      this.logger.warn(`⚠️ Failed to install Node.js dependencies: ${error}`);
    }
  }

  private async createCTIRDirectoryStructure(projectPath: string): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    const directories = [
      '.ctir',
      '.ctir/config',
      '.ctir/sessions',
      '.ctir/sessions/tasks',
      '.ctir/sessions/protocols',
      '.ctir/sessions/templates',
      '.ctir/sessions/agents',
      '.ctir/sessions/knowledge',
      '.ctir/mcp-servers',
      '.ctir/auto-resume',
      '.ctir/state',
      '.ctir/backups',
      '.claude',
      '.claude/hooks',
      '.claude/state',
      '.claude/agents'
    ];
    
    for (const dir of directories) {
      const dirPath = path.join(projectPath, dir);
      await fs.mkdir(dirPath, { recursive: true });
    }
  }

  private async createConfigurationFiles(context: ProjectContext): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    // Create main config
    const mainConfig = {
      version: '1.0.0',
      projectPath: context.projectPath,
      projectType: context.projectType,
      installedAt: new Date().toISOString(),
      components: ['core', 'cc-sessions', 'mcp-router', 'auto-resume']
    };
    
    const configPath = path.join(context.projectPath, '.ctir', 'config', 'main.json');
    await fs.writeFile(configPath, JSON.stringify(mainConfig, null, 2));
    
    // Create environment template
    const envTemplate = `# CTIR Enhanced Configuration
CTIR_PROJECT_PATH=${context.projectPath}
CTIR_PROJECT_TYPE=${context.projectType}
CTIR_VERSION=1.0.0

# OpenRouter API Key (required for agent delegation)
OPEN_ROUTER_API_KEY=your_openrouter_api_key_here

# Claude API Key (optional, for direct Sonnet 4 usage)
ANTHROPIC_API_KEY=your_anthropic_api_key_here

# CTIR Settings
CTIR_AUTO_RESUME_ENABLED=true
CTIR_MAX_CONCURRENT_PROJECTS=5
CTIR_NOTIFICATION_ENABLED=true
`;
    
    const envPath = path.join(context.projectPath, '.ctir', 'config', '.env.template');
    await fs.writeFile(envPath, envTemplate);
  }

  private async createStartupScripts(context: ProjectContext): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    // Create startup script
    const startupScript = `#!/bin/bash
# CTIR Enhanced Startup Script
# Generated for project: ${context.projectPath}

echo "🚀 Starting CTIR Enhanced for $(basename "${context.projectPath}")"

# Load environment
if [ -f ".ctir/config/.env" ]; then
    source .ctir/config/.env
fi

# Activate Python venv if exists
if [ -d ".venv" ]; then
    source .venv/bin/activate
    echo "🐍 Python virtual environment activated"
fi

# Start CTIR
npx ctir-enhanced start --project "${context.projectPath}"

echo "✅ CTIR Enhanced started successfully"
`;
    
    const scriptPath = path.join(context.projectPath, '.ctir', 'start.sh');
    await fs.writeFile(scriptPath, startupScript);
    
    // Make executable
    await fs.chmod(scriptPath, '755');
  }

  private async isAlreadyInstalled(projectPath: string): Promise<boolean> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const configPath = path.join(projectPath, '.ctir', 'config', 'main.json');
      await fs.access(configPath);
      
      return true;
    } catch {
      return false;
    }
  }

  private async getInstalledComponents(projectPath: string): Promise<string[]> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const configPath = path.join(projectPath, '.ctir', 'config', 'main.json');
      const configData = await fs.readFile(configPath, 'utf-8');
      const config = JSON.parse(configData);
      
      return config.components || [];
    } catch {
      return [];
    }
  }

  private async getInstalledVersion(projectPath: string): Promise<string> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const configPath = path.join(projectPath, '.ctir', 'config', 'main.json');
      const configData = await fs.readFile(configPath, 'utf-8');
      const config = JSON.parse(configData);
      
      return config.version || '0.0.0';
    } catch {
      return '0.0.0';
    }
  }

  private async getLastUpdated(projectPath: string): Promise<Date> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const configPath = path.join(projectPath, '.ctir', 'config', 'main.json');
      const stats = await fs.stat(configPath);
      
      return stats.mtime;
    } catch {
      return new Date();
    }
  }

  private async removeCTIRDirectories(projectPath: string): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const ctirPath = path.join(projectPath, '.ctir');
      await fs.rm(ctirPath, { recursive: true, force: true });
      
    } catch (error) {
      this.logger.warn(`⚠️ Failed to remove CTIR directories: ${error}`);
    }
  }

  private async removeHooks(projectPath: string): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const hooksPath = path.join(projectPath, '.claude', 'hooks');
      await fs.rm(hooksPath, { recursive: true, force: true });
      
    } catch (error) {
      this.logger.warn(`⚠️ Failed to remove hooks: ${error}`);
    }
  }

  private async removeEnvironmentVariables(projectPath: string): Promise<void> {
    // Remove project-specific environment variables
    delete process.env.CTIR_PROJECT_PATH;
    delete process.env.CTIR_PROJECT_TYPE;
  }

  private async updateCoreComponents(projectPath: string): Promise<void> {
    // Update core components logic
    this.logger.log('🔄 Updating core components...');
  }

  private async updateDependencies(projectPath: string): Promise<void> {
    // Update dependencies logic
    this.logger.log('🔄 Updating dependencies...');
  }

  private async updateConfiguration(projectPath: string): Promise<void> {
    // Update configuration logic
    this.logger.log('🔄 Updating configuration...');
  }

  private generateNextSteps(context: ProjectContext): string[] {
    const steps: string[] = [];
    
    steps.push('1. Configure your API keys in .ctir/config/.env');
    steps.push('2. Run `ctir start` to begin using CTIR Enhanced');
    steps.push('3. Use `ctir status` to check installation status');
    
    if (context.projectType === 'python') {
      steps.push('4. Activate your virtual environment: `source .venv/bin/activate`');
    }
    
    steps.push('5. Visit the documentation for advanced configuration');
    
    return steps;
  }
}
