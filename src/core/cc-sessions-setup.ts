// cc-sessions Auto-Setup - Configurazione automatica cc-sessions per progetto
import { ProjectContext } from './project-detector';
import { PythonVenvManager } from './python-venv-manager';

export interface CCSessionsConfig {
  projectPath: string;
  sessionsPath: string;
  developerName: string;
  triggerPhrases: string[];
  blockedTools: string[];
  branchRules: BranchRule[];
}

export interface BranchRule {
  taskPrefix: string;
  branchPrefix: string;
  description: string;
}

export class CCSessionsSetup {
  private logger = console; // TODO: Replace with proper logger
  private venvManager = new PythonVenvManager();

  async setupCCSessions(context: ProjectContext): Promise<boolean> {
    try {
      this.logger.log(`📁 Setting up cc-sessions for project: ${context.projectPath}`);
      
      // 1. Create .ctir directory structure
      await this.createCTIRDirectoryStructure(context);
      
      // 2. Install cc-sessions if Python project
      if (context.projectType === 'python') {
        await this.installCCSessions(context);
      }
      
      // 3. Create cc-sessions configuration
      await this.createCCSessionsConfig(context);
      
      // 4. Setup hooks
      await this.setupHooks(context);
      
      // 5. Initialize sessions directory
      await this.initializeSessionsDirectory(context);
      
      this.logger.log('✅ cc-sessions setup completed successfully');
      return true;
    } catch (error) {
      this.logger.error(`❌ Failed to setup cc-sessions: ${error}`);
      return false;
    }
  }

  async createCTIRDirectoryStructure(context: ProjectContext): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');

    const directories = [
      '.ctir',
      '.ctir/sessions',
      '.ctir/sessions/tasks',
      '.ctir/sessions/protocols',
      '.ctir/sessions/templates',
      '.ctir/sessions/agents',
      '.ctir/sessions/knowledge',
      '.ctir/config',
      '.ctir/mcp-servers',
      '.ctir/auto-resume',
      '.claude',
      '.claude/hooks',
      '.claude/state',
      '.claude/agents'
    ];

    for (const dir of directories) {
      const dirPath = path.join(context.projectPath, dir);
      try {
        await fs.mkdir(dirPath, { recursive: true });
        this.logger.log(`📁 Created directory: ${dir}`);
      } catch (error) {
        // Directory might already exist, that's ok
      }
    }
  }

  async installCCSessions(context: ProjectContext): Promise<void> {
    if (context.projectType !== 'python') {
      return;
    }

    try {
      this.logger.log('📦 Installing cc-sessions in Python virtual environment');
      
      // Activate venv if not active
      const pythonContext = context as any; // Type assertion for Python context
      if (!pythonContext.isVenvActive) {
        await this.venvManager.activateVenv(pythonContext);
      }
      
      // Install cc-sessions
      await this.installPackage(pythonContext.venvPath, 'cc-sessions');
      
      this.logger.log('✅ cc-sessions installed successfully');
    } catch (error) {
      this.logger.error(`❌ Failed to install cc-sessions: ${error}`);
      throw error;
    }
  }

  async createCCSessionsConfig(context: ProjectContext): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');

    const config: CCSessionsConfig = {
      projectPath: context.projectPath,
      sessionsPath: context.ccSessionsPath,
      developerName: await this.getDeveloperName(),
      triggerPhrases: [
        'go ahead',
        'make it so',
        'ship it',
        'implement',
        'do it',
        'execute'
      ],
      blockedTools: [
        'Edit',
        'Write',
        'MultiEdit'
      ],
      branchRules: [
        {
          taskPrefix: 'h-',
          branchPrefix: 'feature/',
          description: 'High priority features'
        },
        {
          taskPrefix: 'm-',
          branchPrefix: 'feature/',
          description: 'Medium priority features'
        },
        {
          taskPrefix: 'l-',
          branchPrefix: 'feature/',
          description: 'Low priority features'
        },
        {
          taskPrefix: 'fix-',
          branchPrefix: 'fix/',
          description: 'Bug fixes'
        },
        {
          taskPrefix: 'refactor-',
          branchPrefix: 'refactor/',
          description: 'Refactoring tasks'
        }
      ]
    };

    const configPath = path.join(context.projectPath, '.ctir', 'config', 'cc-sessions.json');
    await fs.writeFile(configPath, JSON.stringify(config, null, 2));
    
    this.logger.log('📝 Created cc-sessions configuration');
  }

  async setupHooks(context: ProjectContext): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');

    // Create basic hook files
    const hooks = [
      {
        name: 'session-start.py',
        content: this.getSessionStartHook()
      },
      {
        name: 'user-messages.py',
        content: this.getUserMessagesHook()
      },
      {
        name: 'sessions-enforce.py',
        content: this.getSessionsEnforceHook()
      }
    ];

    for (const hook of hooks) {
      const hookPath = path.join(context.projectPath, '.claude', 'hooks', hook.name);
      await fs.writeFile(hookPath, hook.content);
      this.logger.log(`🔗 Created hook: ${hook.name}`);
    }
  }

  async initializeSessionsDirectory(context: ProjectContext): Promise<void> {
    const fs = await import('fs/promises');
    const path = await import('path');

    // Create sessions directory
    const sessionsDir = path.join(context.projectPath, 'sessions');
    await fs.mkdir(sessionsDir, { recursive: true });
    
    // Create tasks directory
    const tasksDir = path.join(sessionsDir, 'tasks');
    await fs.mkdir(tasksDir, { recursive: true });
    
    // Create initial task template
    const taskTemplate = this.getTaskTemplate();
    const templatePath = path.join(tasksDir, 'template.md');
    await fs.writeFile(templatePath, taskTemplate);
    
    this.logger.log('📁 Initialized sessions directory');
  }

  private async getDeveloperName(): Promise<string> {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);

      const { stdout } = await execAsync('git config user.name');
      return stdout.trim() || 'the developer';
    } catch {
      return 'the developer';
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

  private getSessionStartHook(): string {
    return `#!/usr/bin/env python3
"""Session start hook for CTIR project."""
import json
import os
from pathlib import Path

# Get project root
PROJECT_ROOT = Path.cwd()

# Load CTIR configuration
try:
    config_path = PROJECT_ROOT / '.ctir' / 'config' / 'cc-sessions.json'
    if config_path.exists():
        with open(config_path, 'r') as f:
            config = json.load(f)
            developer_name = config.get('developer_name', 'the developer')
    else:
        developer_name = 'the developer'
except:
    developer_name = 'the developer'

# Initialize context
context = f"""You are beginning a new context window with {developer_name}.

This is a CTIR-enhanced project with cc-sessions integration.
Task management and persistence are handled automatically.

"""

# Check for active task
sessions_dir = PROJECT_ROOT / 'sessions'
if sessions_dir.exists():
    task_state_file = PROJECT_ROOT / '.claude' / 'state' / 'task-state.json'
    if task_state_file.exists():
        try:
            with open(task_state_file, 'r') as f:
                task_state = json.load(f)
                if task_state.get("task"):
                    context += f"""
Current task: {task_state['task']}
Branch: {task_state.get('branch', 'Not set')}
Services: {', '.join(task_state.get('services', []))}

Continue from where you left off.
"""
        except:
            pass

print(context)
`;
  }

  private getUserMessagesHook(): string {
    return `#!/usr/bin/env python3
"""User messages hook for CTIR project."""
import json
import os
from pathlib import Path

# Get project root
PROJECT_ROOT = Path.cwd()

# Load configuration
try:
    config_path = PROJECT_ROOT / '.ctir' / 'config' / 'cc-sessions.json'
    if config_path.exists():
        with open(config_path, 'r') as f:
            config = json.load(f)
            trigger_phrases = config.get('trigger_phrases', [])
    else:
        trigger_phrases = ['go ahead', 'make it so', 'ship it']
except:
    trigger_phrases = ['go ahead', 'make it so', 'ship it']

# Check for trigger phrases
message = input()
if any(phrase.lower() in message.lower() for phrase in trigger_phrases):
    # Switch to implementation mode
    daic_state_file = PROJECT_ROOT / '.claude' / 'state' / 'daic-mode.json'
    with open(daic_state_file, 'w') as f:
        json.dump({"mode": "implementation"}, f, indent=2)
`;
  }

  private getSessionsEnforceHook(): string {
    return `#!/usr/bin/env python3
"""Sessions enforce hook for CTIR project."""
import json
import os
from pathlib import Path

# Get project root
PROJECT_ROOT = Path.cwd()

# Check DAIC mode
daic_state_file = PROJECT_ROOT / '.claude' / 'state' / 'daic-mode.json'
try:
    with open(daic_state_file, 'r') as f:
        daic_state = json.load(f)
        mode = daic_state.get('mode', 'discussion')
except:
    mode = 'discussion'

# Block tools in discussion mode
if mode == 'discussion':
    print("❌ BLOCKED: In discussion mode. Use trigger phrases to enter implementation mode.")
    exit(1)
`;
  }

  private getTaskTemplate(): string {
    return `---
task_id: "template"
priority: "m"
status: "pending"
created: "{{date}}"
description: "Task description here"
services_involved: []
---

# Task: {{task_name}}

## Description
{{description}}

## Success Criteria
- [ ] Criterion 1
- [ ] Criterion 2
- [ ] Criterion 3

## Work Log
- {{date}}: Task created
`;
  }
}
