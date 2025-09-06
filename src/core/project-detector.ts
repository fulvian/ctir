// CTIR Project Detector - Auto-detection e configurazione progetti
export interface ProjectContext {
  projectPath: string;
  projectType: 'python' | 'node' | 'mixed' | 'other';
  venvPath?: string;
  mainLanguage: string;
  dependencies: string[];
  gitRepo?: string;
  ccSessionsPath: string;
  ctirConfigPath: string;
  isVenvActive: boolean;
}

export interface PythonProjectContext extends ProjectContext {
  projectType: 'python';
  venvPath: string;
  pythonVersion: string;
  pipPackages: string[];
  requirementsFiles: string[];
}

export interface NodeProjectContext extends ProjectContext {
  projectType: 'node';
  nodeVersion: string;
  npmPackages: string[];
  packageManager: 'npm' | 'yarn' | 'pnpm';
}

export class CTIRProjectDetector {
  private logger = console; // TODO: Replace with proper logger

  async detectProjectContext(projectPath: string): Promise<ProjectContext> {
    this.logger.log(`🔍 Detecting project context for: ${projectPath}`);
    
    const context: Partial<ProjectContext> = {
      projectPath,
      ccSessionsPath: `${projectPath}/.ctir/sessions`,
      ctirConfigPath: `${projectPath}/.ctir/config.json`
    };

    // Detect Python project
    const pythonContext = await this.detectPythonProject(projectPath);
    if (pythonContext) {
      return pythonContext;
    }

    // Detect Node.js project
    const nodeContext = await this.detectNodeProject(projectPath);
    if (nodeContext) {
      return nodeContext;
    }

    // Detect mixed project
    const mixedContext = await this.detectMixedProject(projectPath);
    if (mixedContext) {
      return mixedContext;
    }

    // Default to 'other'
    return {
      ...context,
      projectType: 'other',
      mainLanguage: 'unknown',
      dependencies: [],
      isVenvActive: false
    } as ProjectContext;
  }

  private async detectPythonProject(projectPath: string): Promise<PythonProjectContext | null> {
    const fs = await import('fs/promises');
    const path = await import('path');

    try {
      // Check for Python indicators
      const pythonIndicators = [
        'requirements.txt',
        'pyproject.toml',
        'setup.py',
        'Pipfile',
        'poetry.lock',
        '.venv',
        'venv',
        'env'
      ];

      const hasPythonIndicators = await Promise.all(
        pythonIndicators.map(async (indicator) => {
          try {
            await fs.access(path.join(projectPath, indicator));
            return true;
          } catch {
            return false;
          }
        })
      );

      if (!hasPythonIndicators.some(Boolean)) {
        return null;
      }

      // Detect virtual environment
      const venvPath = await this.detectVirtualEnvironment(projectPath);
      
      // Get Python version
      const pythonVersion = await this.getPythonVersion(venvPath);
      
      // Get pip packages
      const pipPackages = await this.getPipPackages(venvPath);
      
      // Get requirements files
      const requirementsFiles = await this.getRequirementsFiles(projectPath);

      this.logger.log(`✅ Python project detected: ${projectPath}`);
      this.logger.log(`   Virtual env: ${venvPath || 'Not found'}`);
      this.logger.log(`   Python version: ${pythonVersion}`);
      this.logger.log(`   Packages: ${pipPackages.length}`);

      return {
        projectPath,
        projectType: 'python',
        venvPath: venvPath || '',
        mainLanguage: 'python',
        dependencies: pipPackages,
        ccSessionsPath: `${projectPath}/.ctir/sessions`,
        ctirConfigPath: `${projectPath}/.ctir/config.json`,
        isVenvActive: !!venvPath,
        pythonVersion,
        pipPackages,
        requirementsFiles
      };
    } catch (error) {
      this.logger.error(`Error detecting Python project: ${error}`);
      return null;
    }
  }

  private async detectNodeProject(projectPath: string): Promise<NodeProjectContext | null> {
    const fs = await import('fs/promises');
    const path = await import('path');

    try {
      // Check for Node.js indicators
      const nodeIndicators = [
        'package.json',
        'node_modules',
        'yarn.lock',
        'pnpm-lock.yaml'
      ];

      const hasNodeIndicators = await Promise.all(
        nodeIndicators.map(async (indicator) => {
          try {
            await fs.access(path.join(projectPath, indicator));
            return true;
          } catch {
            return false;
          }
        })
      );

      if (!hasNodeIndicators.some(Boolean)) {
        return null;
      }

      // Detect package manager
      const packageManager = await this.detectPackageManager(projectPath);
      
      // Get Node.js version
      const nodeVersion = await this.getNodeVersion();
      
      // Get npm packages
      const npmPackages = await this.getNpmPackages(projectPath);

      this.logger.log(`✅ Node.js project detected: ${projectPath}`);
      this.logger.log(`   Package manager: ${packageManager}`);
      this.logger.log(`   Node version: ${nodeVersion}`);
      this.logger.log(`   Packages: ${npmPackages.length}`);

      return {
        projectPath,
        projectType: 'node',
        mainLanguage: 'javascript',
        dependencies: npmPackages,
        ccSessionsPath: `${projectPath}/.ctir/sessions`,
        ctirConfigPath: `${projectPath}/.ctir/config.json`,
        isVenvActive: false,
        nodeVersion,
        npmPackages,
        packageManager
      };
    } catch (error) {
      this.logger.error(`Error detecting Node.js project: ${error}`);
      return null;
    }
  }

  private async detectMixedProject(projectPath: string): Promise<ProjectContext | null> {
    const pythonContext = await this.detectPythonProject(projectPath);
    const nodeContext = await this.detectNodeProject(projectPath);

    if (pythonContext && nodeContext) {
      this.logger.log(`✅ Mixed project detected: ${projectPath}`);
      return {
        projectPath,
        projectType: 'mixed',
        mainLanguage: 'mixed',
        dependencies: [...pythonContext.dependencies, ...nodeContext.dependencies],
        ccSessionsPath: `${projectPath}/.ctir/sessions`,
        ctirConfigPath: `${projectPath}/.ctir/config.json`,
        isVenvActive: pythonContext.isVenvActive
      };
    }

    return null;
  }

  private async detectVirtualEnvironment(projectPath: string): Promise<string | null> {
    const fs = await import('fs/promises');
    const path = await import('path');

    const venvPaths = [
      path.join(projectPath, '.venv'),
      path.join(projectPath, 'venv'),
      path.join(projectPath, 'env'),
      path.join(projectPath, '.env')
    ];

    for (const venvPath of venvPaths) {
      try {
        await fs.access(venvPath);
        // Check if it's actually a virtual environment
        const pythonPath = path.join(venvPath, 'bin', 'python');
        const pythonPathWin = path.join(venvPath, 'Scripts', 'python.exe');
        
        try {
          await fs.access(pythonPath);
          return venvPath;
        } catch {
          try {
            await fs.access(pythonPathWin);
            return venvPath;
          } catch {
            continue;
          }
        }
      } catch {
        continue;
      }
    }

    return null;
  }

  private async getPythonVersion(venvPath?: string): Promise<string> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const pythonCmd = venvPath 
        ? `${venvPath}/bin/python --version`
        : 'python3 --version';
      
      const { stdout } = await execAsync(pythonCmd);
      return stdout.trim();
    } catch {
      return 'Unknown';
    }
  }

  private async getPipPackages(venvPath?: string): Promise<string[]> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const pipCmd = venvPath 
        ? `${venvPath}/bin/pip list --format=freeze`
        : 'pip3 list --format=freeze';
      
      const { stdout } = await execAsync(pipCmd);
      return stdout.split('\n').filter(line => line.trim());
    } catch {
      return [];
    }
  }

  private async getRequirementsFiles(projectPath: string): Promise<string[]> {
    const fs = await import('fs/promises');
    const path = await import('path');

    const requirementsFiles = [
      'requirements.txt',
      'requirements-dev.txt',
      'requirements-prod.txt',
      'pyproject.toml',
      'Pipfile'
    ];

    const foundFiles: string[] = [];
    
    for (const file of requirementsFiles) {
      try {
        await fs.access(path.join(projectPath, file));
        foundFiles.push(file);
      } catch {
        continue;
      }
    }

    return foundFiles;
  }

  private async detectPackageManager(projectPath: string): Promise<'npm' | 'yarn' | 'pnpm'> {
    const fs = await import('fs/promises');
    const path = await import('path');

    try {
      await fs.access(path.join(projectPath, 'yarn.lock'));
      return 'yarn';
    } catch {
      try {
        await fs.access(path.join(projectPath, 'pnpm-lock.yaml'));
        return 'pnpm';
      } catch {
        return 'npm';
      }
    }
  }

  private async getNodeVersion(): Promise<string> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const { stdout } = await execAsync('node --version');
      return stdout.trim();
    } catch {
      return 'Unknown';
    }
  }

  private async getNpmPackages(projectPath: string): Promise<string[]> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const packageJsonPath = path.join(projectPath, 'package.json');
      const packageJson = JSON.parse(await fs.readFile(packageJsonPath, 'utf-8'));
      
      const dependencies = {
        ...packageJson.dependencies,
        ...packageJson.devDependencies
      };
      
      return Object.keys(dependencies);
    } catch {
      return [];
    }
  }
}
