// Project Initializer - Inizializzazione progetto
import { ProjectContext } from '../core/project-detector';
import { CTIRInstaller } from './ctir-installer';

export interface ProjectInitOptions {
  projectName: string;
  projectPath: string;
  projectType: 'python' | 'node' | 'mixed' | 'custom';
  template?: string;
  dependencies?: string[];
  gitInit?: boolean;
  readme?: boolean;
  license?: string;
}

export interface ProjectInitResult {
  success: boolean;
  projectPath: string;
  projectType: string;
  createdFiles: string[];
  installedComponents: string[];
  nextSteps: string[];
  errors: string[];
}

export class ProjectInitializer {
  private logger = console; // TODO: Replace with proper logger
  private installer = new CTIRInstaller();

  async initializeProject(options: ProjectInitOptions): Promise<ProjectInitResult> {
    const startTime = Date.now();
    
    this.logger.log(`🚀 Initializing new project: ${options.projectName}`);
    
    const result: ProjectInitResult = {
      success: false,
      projectPath: options.projectPath,
      projectType: options.projectType,
      createdFiles: [],
      installedComponents: [],
      nextSteps: [],
      errors: []
    };
    
    try {
      // 1. Create project directory
      await this.createProjectDirectory(options.projectPath);
      result.createdFiles.push(options.projectPath);
      
      // 2. Initialize project structure
      await this.createProjectStructure(options);
      result.createdFiles.push(...await this.getCreatedFiles(options.projectPath));
      
      // 3. Initialize git repository
      if (options.gitInit) {
        await this.initializeGit(options.projectPath);
        result.createdFiles.push('.git');
      }
      
      // 4. Create project files
      await this.createProjectFiles(options);
      result.createdFiles.push(...await this.getCreatedFiles(options.projectPath));
      
      // 5. Install dependencies
      if (options.dependencies && options.dependencies.length > 0) {
        await this.installProjectDependencies(options);
      }
      
      // 6. Install CTIR
      const installResult = await this.installer.install({
        projectPath: options.projectPath,
        verbose: true
      });
      
      if (installResult.success) {
        result.installedComponents = installResult.installedComponents;
      } else {
        result.errors.push(...installResult.errors);
      }
      
      // 7. Generate next steps
      result.nextSteps = this.generateNextSteps(options);
      
      result.success = true;
      
      const duration = Date.now() - startTime;
      this.logger.log(`✅ Project initialized in ${duration}ms`);
      
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : String(error));
      this.logger.error(`❌ Project initialization failed: ${error}`);
    }
    
    return result;
  }

  async createFromTemplate(
    templateName: string,
    projectName: string,
    projectPath: string
  ): Promise<ProjectInitResult> {
    
    this.logger.log(`📋 Creating project from template: ${templateName}`);
    
    const templateOptions = await this.getTemplateOptions(templateName);
    
    const options: ProjectInitOptions = {
      projectName,
      projectPath,
      projectType: templateOptions.projectType,
      template: templateName,
      dependencies: templateOptions.dependencies,
      gitInit: true,
      readme: true,
      license: templateOptions.license
    };
    
    return await this.initializeProject(options);
  }

  async getAvailableTemplates(): Promise<Array<{
    name: string;
    description: string;
    projectType: string;
    dependencies: string[];
    features: string[];
  }>> {
    return [
      {
        name: 'python-web',
        description: 'Python web application with Flask/FastAPI',
        projectType: 'python',
        dependencies: ['flask', 'fastapi', 'pydantic', 'uvicorn'],
        features: ['REST API', 'Database integration', 'Authentication', 'Testing']
      },
      {
        name: 'python-ml',
        description: 'Python machine learning project',
        projectType: 'python',
        dependencies: ['pandas', 'numpy', 'scikit-learn', 'matplotlib', 'jupyter'],
        features: ['Data analysis', 'ML models', 'Visualization', 'Jupyter notebooks']
      },
      {
        name: 'node-api',
        description: 'Node.js API with Express',
        projectType: 'node',
        dependencies: ['express', 'cors', 'helmet', 'morgan', 'dotenv'],
        features: ['REST API', 'Middleware', 'Security', 'Logging']
      },
      {
        name: 'node-fullstack',
        description: 'Node.js full-stack application',
        projectType: 'node',
        dependencies: ['express', 'react', 'typescript', 'webpack', 'babel'],
        features: ['Frontend', 'Backend', 'TypeScript', 'Build system']
      },
      {
        name: 'mixed-python-node',
        description: 'Mixed Python/Node.js project',
        projectType: 'mixed',
        dependencies: ['python', 'node', 'docker', 'docker-compose'],
        features: ['Python backend', 'Node.js frontend', 'Docker', 'Microservices']
      }
    ];
  }

  private async createProjectDirectory(projectPath: string): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    await fs.mkdir(projectPath, { recursive: true });
  }

  private async createProjectStructure(options: ProjectInitOptions): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    const directories = this.getProjectDirectories(options);
    
    for (const dir of directories) {
      const dirPath = path.join(options.projectPath, dir);
      await fs.mkdir(dirPath, { recursive: true });
    }
  }

  private getProjectDirectories(options: ProjectInitOptions): string[] {
    const baseDirs = ['src', 'tests', 'docs', 'scripts'];
    
    switch (options.projectType) {
      case 'python':
        return [...baseDirs, 'src/main', 'src/utils', 'src/models', 'src/api', 'tests/unit', 'tests/integration'];
      case 'node':
        return [...baseDirs, 'src/components', 'src/pages', 'src/utils', 'src/api', 'public', 'dist'];
      case 'mixed':
        return [...baseDirs, 'python', 'node', 'docker', 'src/python', 'src/node'];
      default:
        return baseDirs;
    }
  }

  private async initializeGit(projectPath: string): Promise<void> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      await execAsync('git init', { cwd: projectPath });
      
      // Create .gitignore
      await this.createGitignore(projectPath);
      
    } catch (error) {
      this.logger.warn(`⚠️ Failed to initialize git: ${error}`);
    }
  }

  private async createGitignore(projectPath: string): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    const gitignoreContent = `# CTIR Enhanced
.ctir/
.claude/

# Python
__pycache__/
*.py[cod]
*$py.class
*.so
.Python
build/
develop-eggs/
dist/
downloads/
eggs/
.eggs/
lib/
lib64/
parts/
sdist/
var/
wheels/
*.egg-info/
.installed.cfg
*.egg
MANIFEST

# Virtual environments
.env
.venv
env/
venv/
ENV/
env.bak/
venv.bak/

# Node.js
node_modules/
npm-debug.log*
yarn-debug.log*
yarn-error.log*
lerna-debug.log*
.pnpm-debug.log*

# Runtime data
pids
*.pid
*.seed
*.pid.lock

# Coverage directory used by tools like istanbul
coverage/
*.lcov

# nyc test coverage
.nyc_output

# Grunt intermediate storage
.grunt

# Bower dependency directory
bower_components

# node-waf configuration
.lock-wscript

# Compiled binary addons
build/Release

# Dependency directories
jspm_packages/

# TypeScript cache
*.tsbuildinfo

# Optional npm cache directory
.npm

# Optional eslint cache
.eslintcache

# Optional stylelint cache
.stylelintcache

# Microbundle cache
.rpt2_cache/
.rts2_cache_cjs/
.rts2_cache_es/
.rts2_cache_umd/

# Optional REPL history
.node_repl_history

# Output of 'npm pack'
*.tgz

# Yarn Integrity file
.yarn-integrity

# dotenv environment variable files
.env.development.local
.env.test.local
.env.production.local
.env.local

# parcel-bundler cache
.cache
.parcel-cache

# Next.js build output
.next
out

# Nuxt.js build / generate output
.nuxt
dist

# Gatsby files
.cache/
public

# Storybook build outputs
.out
.storybook-out
storybook-static

# Temporary folders
tmp/
temp/

# Logs
logs
*.log

# Runtime data
pids
*.pid
*.seed
*.pid.lock

# Directory for instrumented libs generated by jscoverage/JSCover
lib-cov

# Coverage directory used by tools like istanbul
coverage
*.lcov

# Grunt intermediate storage
.grunt

# Bower dependency directory
bower_components

# node-waf configuration
.lock-wscript

# Compiled binary addons
build/Release

# Dependency directories
node_modules/
jspm_packages/

# Optional npm cache directory
.npm

# Optional eslint cache
.eslintcache

# Optional REPL history
.node_repl_history

# Output of 'npm pack'
*.tgz

# Yarn Integrity file
.yarn-integrity

# dotenv environment variables file
.env
.env.test

# parcel-bundler cache
.cache
.parcel-cache

# next.js build output
.next

# nuxt.js build output
.nuxt

# vuepress build output
.vuepress/dist

# Serverless directories
.serverless/

# FuseBox cache
.fusebox/

# DynamoDB Local files
.dynamodb/

# TernJS port file
.tern-port

# Stores VSCode versions used for testing VSCode extensions
.vscode-test

# IDE
.vscode/
.idea/
*.swp
*.swo
*~

# OS
.DS_Store
.DS_Store?
._*
.Spotlight-V100
.Trashes
ehthumbs.db
Thumbs.db
`;
    
    const gitignorePath = path.join(projectPath, '.gitignore');
    await fs.writeFile(gitignorePath, gitignoreContent);
  }

  private async createProjectFiles(options: ProjectInitOptions): Promise<void> {
    // Create README
    if (options.readme) {
      await this.createReadme(options);
    }
    
    // Create license
    if (options.license) {
      await this.createLicense(options);
    }
    
    // Create package.json or requirements.txt
    await this.createDependencyFiles(options);
    
    // Create main files
    await this.createMainFiles(options);
  }

  private async createReadme(options: ProjectInitOptions): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    const readmeContent = `# ${options.projectName}

A ${options.projectType} project created with CTIR Enhanced.

## Getting Started

### Prerequisites

- Node.js (if using Node.js components)
- Python 3.11+ (if using Python components)
- Git

### Installation

1. Install dependencies:
   \`\`\`bash
   ${this.getInstallCommand(options.projectType)}
   \`\`\`

2. Start CTIR Enhanced:
   \`\`\`bash
   ctir start
   \`\`\`

### Project Structure

\`\`\`
${options.projectName}/
├── src/                 # Source code
├── tests/               # Test files
├── docs/                # Documentation
├── scripts/             # Build and utility scripts
├── .ctir/               # CTIR Enhanced configuration
└── README.md            # This file
\`\`\`

### Development

This project is enhanced with CTIR (Claude Task Intelligence Router) for intelligent task management and AI-assisted development.

- **Sonnet 4**: Master orchestrator for complex tasks
- **cc-sessions**: Task management and persistence
- **MCP Router**: Specialized AI agents for different task types
- **Auto-resume**: Automatic project state management

### Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

### License

${options.license ? `This project is licensed under the ${options.license} license.` : 'See LICENSE file for details.'}
`;
    
    const readmePath = path.join(options.projectPath, 'README.md');
    await fs.writeFile(readmePath, readmeContent);
  }

  private async createLicense(options: ProjectInitOptions): Promise<void> {
    if (!options.license) return;
    
    const fs = await import('fs/promises');
    const path = await import('path');
    
    const licenseContent = this.getLicenseContent(options.license);
    const licensePath = path.join(options.projectPath, 'LICENSE');
    await fs.writeFile(licensePath, licenseContent);
  }

  private getLicenseContent(license: string): string {
    const licenses = {
      'MIT': `MIT License

Copyright (c) ${new Date().getFullYear()}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`,
      'Apache-2.0': `Apache License
Version 2.0, January 2004
http://www.apache.org/licenses/

TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

1. Definitions.

"License" shall mean the terms and conditions for use, reproduction, and distribution as defined by Sections 1 through 9 of this document.

"Licensor" shall mean the copyright owner or entity granting the License.

"Legal Entity" shall mean the union of the acting entity and all other entities that control, are controlled by, or are under common control with that entity. For the purposes of this definition, "control" means (i) the power, direct or indirect, to cause the direction or management of such entity, whether by contract or otherwise, or (ii) ownership of fifty percent (50%) or more of the outstanding shares, or (iii) beneficial ownership of such entity.

"You" (or "Your") shall mean an individual or Legal Entity exercising permissions granted by this License.

"Source" shall mean the preferred form for making modifications, including but not limited to software source code, documentation source, and configuration files.

"Object" shall mean any form resulting from mechanical transformation or translation of a Source form, including but not limited to compiled object code, generated documentation, and conversions to other media types.

"Work" shall mean the work of authorship, whether in Source or Object form, made available under the License, as indicated by a copyright notice that is included in or attached to the work.

"Derivative Works" shall mean any work, whether in Source or Object form, that is based upon (or derived from) the Work and for which the editorial revisions, annotations, elaborations, or other modifications represent, as a whole, an original work of authorship. For the purposes of this License, Derivative Works shall not include works that remain separable from, or merely link (or bind by name) to the interfaces of, the Work and derivative works thereof.

"Contribution" shall mean any work of authorship, including the original version of the Work and any modifications or additions to that Work or Derivative Works thereof, that is intentionally submitted to Licensor for inclusion in the Work by the copyright owner or by an individual or Legal Entity authorized to submit on behalf of the copyright owner. For the purposes of this definition, "submitted" means any form of electronic, verbal, or written communication sent to the Licensor or its representatives, including but not limited to communication on electronic mailing lists, source code control systems, and issue tracking systems that are managed by, or on behalf of, the Licensor for the purpose of discussing and improving the Work, but excluding communication that is conspicuously marked or otherwise designated in writing by the copyright owner as "Not a Contribution."

"Contributor" shall mean Licensor and any individual or Legal Entity on behalf of whom a Contribution has been received by Licensor and subsequently incorporated within the Work.

2. Grant of Copyright License. Subject to the terms and conditions of this License, each Contributor hereby grants to You a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable copyright license to use, reproduce, modify, distribute, and prepare Derivative Works of, and to display and perform the Work and such Derivative Works in all media and formats whether now known or hereafter devised.

3. Grant of Patent License. Subject to the terms and conditions of this License, each Contributor hereby grants to You a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable (except as stated in this section) patent license to make, have made, use, offer to sell, sell, import, and otherwise transfer the Work, where such license applies only to those patent claims licensable by such Contributor that are necessarily infringed by their Contribution(s) alone or by combination of their Contribution(s) with the Work to which such Contribution(s) was submitted. If You institute patent litigation against any entity (including a cross-claim or counterclaim in a lawsuit) alleging that the Work or a Contribution incorporated within the Work constitutes direct or contributory patent infringement, then any patent licenses granted to You under this License for that Work shall terminate as of the date such litigation is filed.

4. Redistribution. You may reproduce and distribute copies of the Work or Derivative Works thereof in any medium, with or without modifications, and in Source or Object form, provided that You meet the following conditions:

(a) You must give any other recipients of the Work or Derivative Works a copy of this License; and

(b) You must cause any modified files to carry prominent notices stating that You changed the files; and

(c) You must retain, in the Source form of any Derivative Works that You distribute, all copyright, trademark, patent, and attribution notices from the Source form of the Work, excluding those notices that do not pertain to any part of the Derivative Works; and

(d) If the Work includes a "NOTICE" text file as part of its distribution, then any Derivative Works that You distribute must include a readable copy of the attribution notices contained within such NOTICE file, excluding those notices that do not pertain to any part of the Derivative Works, in at least one of the following places: within a NOTICE text file distributed as part of the Derivative Works; within the Source form or documentation, if provided along with the Derivative Works; or, within a display generated by the Derivative Works, if and wherever such third-party notices normally appear. The contents of the NOTICE file are for informational purposes only and do not modify the License. You may add Your own attribution notices within Derivative Works that You distribute, alongside or as an addendum to the NOTICE text from the Work, provided that such additional attribution notices cannot be construed as modifying the License.

You may add Your own copyright notice to Your modifications and may provide additional or different license terms and conditions for use, reproduction, or distribution of Your modifications, or for any such Derivative Works as a whole, provided Your use, reproduction, and distribution of the Work otherwise complies with the conditions stated in this License.

5. Submission of Contributions. Unless You explicitly state otherwise, any Contribution intentionally submitted for inclusion in the Work by You to the Licensor shall be under the terms and conditions of this License, without any additional terms or conditions. Notwithstanding the above, nothing herein shall supersede or modify the terms of any separate license agreement you may have executed with Licensor regarding such Contributions.

6. Trademarks. This License does not grant permission to use the trade names, trademarks, service marks, or product names of the Licensor, except as required for reasonable and customary use in describing the origin of the Work and reproducing the content of the NOTICE file.

7. Disclaimer of Warranty. Unless required by applicable law or agreed to in writing, Licensor provides the Work (and each Contributor provides its Contributions) on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied, including, without limitation, any warranties or conditions of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A PARTICULAR PURPOSE. You are solely responsible for determining the appropriateness of using or redistributing the Work and assume any risks associated with Your exercise of permissions under this License.

8. Limitation of Liability. In no event and under no legal theory, whether in tort (including negligence), contract, or otherwise, unless required by applicable law (such as deliberate and grossly negligent acts) or agreed to in writing, shall any Contributor be liable to You for damages, including any direct, indirect, special, incidental, or consequential damages of any character arising as a result of this License or out of the use or inability to use the Work (including but not limited to damages for loss of goodwill, work stoppage, computer failure or malfunction, or any and all other commercial damages or losses), even if such Contributor has been advised of the possibility of such damages.

9. Accepting Warranty or Support. You may choose to offer, and to charge a fee for, acceptance of support, warranty, indemnity, or other liability obligations and/or rights consistent with this License. However, in accepting such obligations, You may act only on Your own behalf and on Your sole responsibility, not on behalf of any other Contributor, and only if You agree to indemnify, defend, and hold each Contributor harmless for any liability incurred by, or claims asserted against, such Contributor by reason of your accepting any such warranty or support.

END OF TERMS AND CONDITIONS

Copyright ${new Date().getFullYear()}

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.`
    };
    
    return licenses[license] || licenses['MIT'];
  }

  private async createDependencyFiles(options: ProjectInitOptions): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    if (options.projectType === 'python' || options.projectType === 'mixed') {
      // Create requirements.txt
      const requirementsContent = `# CTIR Enhanced Dependencies
ctir-enhanced>=1.0.0

# Project Dependencies
${options.dependencies?.filter(dep => !dep.startsWith('node')).join('\n') || ''}
`;
      
      const requirementsPath = path.join(options.projectPath, 'requirements.txt');
      await fs.writeFile(requirementsPath, requirementsContent);
    }
    
    if (options.projectType === 'node' || options.projectType === 'mixed') {
      // Create package.json
      const packageJson = {
        name: options.projectName.toLowerCase().replace(/\s+/g, '-'),
        version: '1.0.0',
        description: `A ${options.projectType} project created with CTIR Enhanced`,
        main: 'src/index.js',
        scripts: {
          start: 'ctir start',
          test: 'ctir test',
          build: 'ctir build',
          dev: 'ctir dev'
        },
        dependencies: {
          'ctir-enhanced': '^1.0.0',
          ...(options.dependencies?.filter(dep => dep.startsWith('node')).reduce((acc, dep) => {
            acc[dep] = 'latest';
            return acc;
          }, {} as Record<string, string>) || {})
        },
        devDependencies: {},
        keywords: ['ctir', 'ai', 'development', 'automation'],
        author: '',
        license: options.license || 'MIT'
      };
      
      const packageJsonPath = path.join(options.projectPath, 'package.json');
      await fs.writeFile(packageJsonPath, JSON.stringify(packageJson, null, 2));
    }
  }

  private async createMainFiles(options: ProjectInitOptions): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');
    
    if (options.projectType === 'python' || options.projectType === 'mixed') {
      // Create main.py
      const mainPyContent = `#!/usr/bin/env python3
"""
${options.projectName} - Main entry point
Created with CTIR Enhanced
"""

def main():
    """Main function"""
    print("Hello from ${options.projectName}!")
    print("This project is enhanced with CTIR (Claude Task Intelligence Router)")

if __name__ == "__main__":
    main()
`;
      
      const mainPyPath = path.join(options.projectPath, 'src', 'main.py');
      await fs.writeFile(mainPyPath, mainPyContent);
    }
    
    if (options.projectType === 'node' || options.projectType === 'mixed') {
      // Create index.js
      const indexJsContent = `/**
 * ${options.projectName} - Main entry point
 * Created with CTIR Enhanced
 */

console.log('Hello from ${options.projectName}!');
console.log('This project is enhanced with CTIR (Claude Task Intelligence Router)');

module.exports = {
    name: '${options.projectName}',
    version: '1.0.0'
};
`;
      
      const indexJsPath = path.join(options.projectPath, 'src', 'index.js');
      await fs.writeFile(indexJsPath, indexJsContent);
    }
  }

  private async installProjectDependencies(options: ProjectInitOptions): Promise<void> {
    try {
      if (options.projectType === 'python' || options.projectType === 'mixed') {
        const { exec } = await import('child_process');
        const { promisify } = await import('util');
        const execAsync = promisify(exec);
        
        await execAsync('pip install -r requirements.txt', { cwd: options.projectPath });
      }
      
      if (options.projectType === 'node' || options.projectType === 'mixed') {
        const { exec } = await import('child_process');
        const { promisify } = await import('util');
        const execAsync = promisify(exec);
        
        await execAsync('npm install', { cwd: options.projectPath });
      }
      
    } catch (error) {
      this.logger.warn(`⚠️ Failed to install project dependencies: ${error}`);
    }
  }

  private async getTemplateOptions(templateName: string): Promise<{
    projectType: string;
    dependencies: string[];
    license: string;
  }> {
    const templates = await this.getAvailableTemplates();
    const template = templates.find(t => t.name === templateName);
    
    if (!template) {
      throw new Error(`Template not found: ${templateName}`);
    }
    
    return {
      projectType: template.projectType,
      dependencies: template.dependencies,
      license: 'MIT'
    };
  }

  private getInstallCommand(projectType: string): string {
    switch (projectType) {
      case 'python':
        return 'pip install -r requirements.txt';
      case 'node':
        return 'npm install';
      case 'mixed':
        return 'pip install -r requirements.txt && npm install';
      default:
        return 'See project documentation';
    }
  }

  private async getCreatedFiles(projectPath: string): Promise<string[]> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const files: string[] = [];
      const walkDir = async (dir: string) => {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          
          if (entry.isDirectory()) {
            await walkDir(fullPath);
          } else {
            files.push(path.relative(projectPath, fullPath));
          }
        }
      };
      
      await walkDir(projectPath);
      return files;
      
    } catch {
      return [];
    }
  }

  private generateNextSteps(options: ProjectInitOptions): string[] {
    const steps: string[] = [];
    
    steps.push('1. Configure your API keys in .ctir/config/.env');
    steps.push('2. Run `ctir start` to begin using CTIR Enhanced');
    steps.push('3. Use `ctir status` to check installation status');
    
    if (options.projectType === 'python' || options.projectType === 'mixed') {
      steps.push('4. Activate your virtual environment: `source .venv/bin/activate`');
    }
    
    if (options.projectType === 'node' || options.projectType === 'mixed') {
      steps.push('5. Install Node.js dependencies: `npm install`');
    }
    
    steps.push('6. Visit the documentation for advanced configuration');
    steps.push('7. Start developing with AI-assisted coding!');
    
    return steps;
  }
}
