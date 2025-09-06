// Python Virtual Environment Manager - Gestione automatica venv
import { ProjectContext, PythonProjectContext } from './project-detector';

export interface VenvStatus {
  isActive: boolean;
  path: string;
  pythonVersion: string;
  packages: string[];
}

export class PythonVenvManager {
  private logger = console; // TODO: Replace with proper logger

  async activateVenv(context: PythonProjectContext): Promise<boolean> {
    if (!context.venvPath) {
      this.logger.log('⚠️ No virtual environment found');
      return false;
    }

    try {
      this.logger.log(`🐍 Activating virtual environment: ${context.venvPath}`);
      
      // Check if venv is already active
      if (await this.isVenvActive(context.venvPath)) {
        this.logger.log('✅ Virtual environment already active');
        return true;
      }

      // Activate venv
      await this.activateVenvScript(context.venvPath);
      
      this.logger.log('✅ Virtual environment activated successfully');
      return true;
    } catch (error) {
      this.logger.error(`❌ Failed to activate virtual environment: ${error}`);
      return false;
    }
  }

  async deactivateVenv(): Promise<void> {
    try {
      // Deactivate current venv if active
      if (process.env.VIRTUAL_ENV) {
        this.logger.log('🐍 Deactivating virtual environment');
        delete process.env.VIRTUAL_ENV;
        delete process.env.PYTHONPATH;
      }
    } catch (error) {
      this.logger.error(`❌ Failed to deactivate virtual environment: ${error}`);
    }
  }

  async getVenvStatus(context: PythonProjectContext): Promise<VenvStatus> {
    try {
      const isActive = await this.isVenvActive(context.venvPath);
      const pythonVersion = await this.getPythonVersion(context.venvPath);
      const packages = await this.getPipPackages(context.venvPath);

      return {
        isActive,
        path: context.venvPath,
        pythonVersion,
        packages
      };
    } catch (error) {
      this.logger.error(`❌ Failed to get venv status: ${error}`);
      return {
        isActive: false,
        path: context.venvPath,
        pythonVersion: 'Unknown',
        packages: []
      };
    }
  }

  async installCTIRDependencies(context: PythonProjectContext): Promise<boolean> {
    try {
      this.logger.log('📦 Installing CTIR dependencies in virtual environment');
      
      const dependencies = [
        'cc-sessions',
        'tiktoken',
        'pydantic',
        'fastapi',
        'uvicorn'
      ];

      for (const dep of dependencies) {
        await this.installPackage(context.venvPath, dep);
      }

      this.logger.log('✅ CTIR dependencies installed successfully');
      return true;
    } catch (error) {
      this.logger.error(`❌ Failed to install CTIR dependencies: ${error}`);
      return false;
    }
  }

  async createVenvIfNotExists(projectPath: string): Promise<string | null> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const venvPath = path.join(projectPath, '.venv');
      
      // Check if venv already exists
      try {
        await fs.access(venvPath);
        this.logger.log('✅ Virtual environment already exists');
        return venvPath;
      } catch {
        // Create new venv
        this.logger.log('🐍 Creating new virtual environment');
        await execAsync(`python3 -m venv ${venvPath}`);
        
        this.logger.log('✅ Virtual environment created successfully');
        return venvPath;
      }
    } catch (error) {
      this.logger.error(`❌ Failed to create virtual environment: ${error}`);
      return null;
    }
  }

  private async isVenvActive(venvPath: string): Promise<boolean> {
    return process.env.VIRTUAL_ENV === venvPath;
  }

  private async activateVenvScript(venvPath: string): Promise<void> {
    const path = await import('path');
    const { exec } = await import('child_process');
    const { promisify } = await import('util');
    const execAsync = promisify(exec);

    // Set environment variables
    process.env.VIRTUAL_ENV = venvPath;
    process.env.PATH = `${path.join(venvPath, 'bin')}:${process.env.PATH}`;
    
    // Update Python path
    const pythonPath = path.join(venvPath, 'lib', 'python3.*', 'site-packages');
    process.env.PYTHONPATH = pythonPath;
  }

  private async getPythonVersion(venvPath: string): Promise<string> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const pythonPath = `${venvPath}/bin/python`;
      const { stdout } = await execAsync(`${pythonPath} --version`);
      return stdout.trim();
    } catch {
      return 'Unknown';
    }
  }

  private async getPipPackages(venvPath: string): Promise<string[]> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const pipPath = `${venvPath}/bin/pip`;
      const { stdout } = await execAsync(`${pipPath} list --format=freeze`);
      return stdout.split('\n').filter(line => line.trim());
    } catch {
      return [];
    }
  }

  private async installPackage(venvPath: string, packageName: string): Promise<void> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const pipPath = `${venvPath}/bin/pip`;
      await execAsync(`${pipPath} install ${packageName}`);
    } catch (error) {
      throw new Error(`Failed to install ${packageName}: ${error}`);
    }
  }
}
