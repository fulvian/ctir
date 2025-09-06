// Configuration Manager - Gestione configurazioni
import { ProjectContext } from '../core/project-detector';

export interface CTIRConfig {
  version: string;
  projectPath: string;
  projectType: string;
  installedAt: string;
  components: string[];
  settings: CTIRSettings;
  agents: AgentConfig[];
  autoResume: AutoResumeConfig;
  notifications: NotificationConfig;
}

export interface CTIRSettings {
  maxConcurrentProjects: number;
  defaultAgent: string;
  fallbackStrategy: string;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  enableMetrics: boolean;
  enableTelemetry: boolean;
}

export interface AgentConfig {
  id: string;
  name: string;
  model: string;
  enabled: boolean;
  temperature: number;
  maxTokens: number;
  specialties: string[];
}

export interface AutoResumeConfig {
  enabled: boolean;
  maxInactivityHours: number;
  autoSaveInterval: number;
  maxResumeAttempts: number;
  resumeDelayMinutes: number;
}

export interface NotificationConfig {
  enabled: boolean;
  desktop: boolean;
  email: boolean;
  webhook?: string;
}

export class ConfigurationManager {
  private logger = console; // TODO: Replace with proper logger
  private configs: Map<string, CTIRConfig> = new Map();

  async loadConfig(projectPath: string): Promise<CTIRConfig | null> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const configPath = path.join(projectPath, '.ctir', 'config', 'main.json');
      const configData = await fs.readFile(configPath, 'utf-8');
      const config = JSON.parse(configData);
      
      this.configs.set(projectPath, config);
      
      this.logger.log(`📁 Configuration loaded for: ${projectPath}`);
      return config;
      
    } catch (error) {
      this.logger.log(`📁 No configuration found for: ${projectPath}`);
      return null;
    }
  }

  async saveConfig(projectPath: string, config: CTIRConfig): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const configPath = path.join(projectPath, '.ctir', 'config', 'main.json');
      
      // Ensure directory exists
      await fs.mkdir(path.dirname(configPath), { recursive: true });
      
      // Save config
      await fs.writeFile(configPath, JSON.stringify(config, null, 2));
      
      // Update in-memory config
      this.configs.set(projectPath, config);
      
      this.logger.log(`💾 Configuration saved for: ${projectPath}`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to save configuration: ${error}`);
      throw error;
    }
  }

  async createDefaultConfig(context: ProjectContext): Promise<CTIRConfig> {
    const config: CTIRConfig = {
      version: '1.0.0',
      projectPath: context.projectPath,
      projectType: context.projectType,
      installedAt: new Date().toISOString(),
      components: ['core', 'cc-sessions', 'mcp-router', 'auto-resume'],
      settings: {
        maxConcurrentProjects: 5,
        defaultAgent: 'sonnet4',
        fallbackStrategy: 'sonnet4',
        logLevel: 'info',
        enableMetrics: true,
        enableTelemetry: false
      },
      agents: [
        {
          id: 'sonnet4',
          name: 'Sonnet 4',
          model: 'claude-sonnet-4',
          enabled: true,
          temperature: 0.3,
          maxTokens: 8000,
          specialties: ['architecture', 'complex-debugging', 'project-creation']
        },
        {
          id: 'technical',
          name: 'Technical Lead',
          model: 'qwen3-coder-480b-a35b',
          enabled: true,
          temperature: 0.3,
          maxTokens: 4000,
          specialties: ['architecture', 'system-design', 'technical-leadership']
        },
        {
          id: 'prototyping',
          name: 'Prototyping Specialist',
          model: 'openai/gpt-oss-120b',
          enabled: true,
          temperature: 0.7,
          maxTokens: 2000,
          specialties: ['rapid-prototyping', 'quick-solutions', 'mvp-development']
        },
        {
          id: 'research',
          name: 'Research Specialist',
          model: 'google/gemini-2.5-pro',
          enabled: true,
          temperature: 0.4,
          maxTokens: 3000,
          specialties: ['research', 'analysis', 'problem-solving']
        },
        {
          id: 'multilang',
          name: 'Multi-Language Developer',
          model: 'qwen2.5-coder-32b',
          enabled: true,
          temperature: 0.5,
          maxTokens: 2500,
          specialties: ['multi-language', 'cross-platform', 'legacy-code']
        },
        {
          id: 'efficiency',
          name: 'Efficiency Champion',
          model: 'agentica/deepcoder-14b',
          enabled: true,
          temperature: 0.2,
          maxTokens: 1500,
          specialties: ['performance', 'optimization', 'efficiency']
        }
      ],
      autoResume: {
        enabled: true,
        maxInactivityHours: 5,
        autoSaveInterval: 15,
        maxResumeAttempts: 3,
        resumeDelayMinutes: 5
      },
      notifications: {
        enabled: true,
        desktop: true,
        email: false
      }
    };
    
    return config;
  }

  async updateConfig(
    projectPath: string,
    updates: Partial<CTIRConfig>
  ): Promise<CTIRConfig> {
    
    try {
      let config = this.configs.get(projectPath);
      
      if (!config) {
        config = await this.loadConfig(projectPath);
        if (!config) {
          throw new Error(`No configuration found for project: ${projectPath}`);
        }
      }
      
      // Merge updates
      const updatedConfig = { ...config, ...updates };
      
      // Save updated config
      await this.saveConfig(projectPath, updatedConfig);
      
      return updatedConfig;
      
    } catch (error) {
      this.logger.error(`❌ Failed to update configuration: ${error}`);
      throw error;
    }
  }

  async updateSettings(
    projectPath: string,
    settings: Partial<CTIRSettings>
  ): Promise<void> {
    
    const config = this.configs.get(projectPath);
    if (!config) {
      throw new Error(`No configuration found for project: ${projectPath}`);
    }
    
    config.settings = { ...config.settings, ...settings };
    await this.saveConfig(projectPath, config);
  }

  async updateAgentConfig(
    projectPath: string,
    agentId: string,
    agentConfig: Partial<AgentConfig>
  ): Promise<void> {
    
    const config = this.configs.get(projectPath);
    if (!config) {
      throw new Error(`No configuration found for project: ${projectPath}`);
    }
    
    const agentIndex = config.agents.findIndex(agent => agent.id === agentId);
    if (agentIndex === -1) {
      throw new Error(`Agent not found: ${agentId}`);
    }
    
    config.agents[agentIndex] = { ...config.agents[agentIndex], ...agentConfig };
    await this.saveConfig(projectPath, config);
  }

  async updateAutoResumeConfig(
    projectPath: string,
    autoResumeConfig: Partial<AutoResumeConfig>
  ): Promise<void> {
    
    const config = this.configs.get(projectPath);
    if (!config) {
      throw new Error(`No configuration found for project: ${projectPath}`);
    }
    
    config.autoResume = { ...config.autoResume, ...autoResumeConfig };
    await this.saveConfig(projectPath, config);
  }

  async updateNotificationConfig(
    projectPath: string,
    notificationConfig: Partial<NotificationConfig>
  ): Promise<void> {
    
    const config = this.configs.get(projectPath);
    if (!config) {
      throw new Error(`No configuration found for project: ${projectPath}`);
    }
    
    config.notifications = { ...config.notifications, ...notificationConfig };
    await this.saveConfig(projectPath, config);
  }

  async getConfig(projectPath: string): Promise<CTIRConfig | null> {
    return this.configs.get(projectPath) || null;
  }

  async getAllConfigs(): Promise<Map<string, CTIRConfig>> {
    return new Map(this.configs);
  }

  async exportConfig(projectPath: string): Promise<string> {
    const config = this.configs.get(projectPath);
    if (!config) {
      throw new Error(`No configuration found for project: ${projectPath}`);
    }
    
    return JSON.stringify(config, null, 2);
  }

  async importConfig(projectPath: string, configData: string): Promise<void> {
    try {
      const config = JSON.parse(configData);
      
      // Validate config structure
      this.validateConfig(config);
      
      // Save config
      await this.saveConfig(projectPath, config);
      
      this.logger.log(`✅ Configuration imported for: ${projectPath}`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to import configuration: ${error}`);
      throw error;
    }
  }

  async resetConfig(projectPath: string): Promise<void> {
    try {
      const fs = await import('fs/promises');
      const path = await import('path');
      
      const configPath = path.join(projectPath, '.ctir', 'config', 'main.json');
      await fs.rm(configPath, { force: true });
      
      this.configs.delete(projectPath);
      
      this.logger.log(`🔄 Configuration reset for: ${projectPath}`);
      
    } catch (error) {
      this.logger.error(`❌ Failed to reset configuration: ${error}`);
      throw error;
    }
  }

  async validateConfig(config: any): Promise<boolean> {
    const requiredFields = ['version', 'projectPath', 'projectType', 'settings', 'agents', 'autoResume', 'notifications'];
    
    for (const field of requiredFields) {
      if (!config[field]) {
        throw new Error(`Missing required field: ${field}`);
      }
    }
    
    // Validate settings
    const requiredSettings = ['maxConcurrentProjects', 'defaultAgent', 'fallbackStrategy', 'logLevel'];
    for (const field of requiredSettings) {
      if (config.settings[field] === undefined) {
        throw new Error(`Missing required setting: ${field}`);
      }
    }
    
    // Validate agents
    if (!Array.isArray(config.agents)) {
      throw new Error('Agents must be an array');
    }
    
    for (const agent of config.agents) {
      const requiredAgentFields = ['id', 'name', 'model', 'enabled'];
      for (const field of requiredAgentFields) {
        if (agent[field] === undefined) {
          throw new Error(`Missing required agent field: ${field}`);
        }
      }
    }
    
    return true;
  }

  async getConfigValue(projectPath: string, path: string): Promise<any> {
    const config = this.configs.get(projectPath);
    if (!config) {
      return null;
    }
    
    const keys = path.split('.');
    let value = config;
    
    for (const key of keys) {
      if (value && typeof value === 'object' && key in value) {
        value = value[key];
      } else {
        return null;
      }
    }
    
    return value;
  }

  async setConfigValue(projectPath: string, path: string, value: any): Promise<void> {
    const config = this.configs.get(projectPath);
    if (!config) {
      throw new Error(`No configuration found for project: ${projectPath}`);
    }
    
    const keys = path.split('.');
    let current = config;
    
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!(key in current)) {
        current[key] = {};
      }
      current = current[key];
    }
    
    current[keys[keys.length - 1]] = value;
    
    await this.saveConfig(projectPath, config);
  }

  async getEnabledAgents(projectPath: string): Promise<AgentConfig[]> {
    const config = this.configs.get(projectPath);
    if (!config) {
      return [];
    }
    
    return config.agents.filter(agent => agent.enabled);
  }

  async getAgentById(projectPath: string, agentId: string): Promise<AgentConfig | null> {
    const config = this.configs.get(projectPath);
    if (!config) {
      return null;
    }
    
    return config.agents.find(agent => agent.id === agentId) || null;
  }

  async enableAgent(projectPath: string, agentId: string): Promise<void> {
    await this.updateAgentConfig(projectPath, agentId, { enabled: true });
  }

  async disableAgent(projectPath: string, agentId: string): Promise<void> {
    await this.updateAgentConfig(projectPath, agentId, { enabled: false });
  }

  async getConfigStatistics(): Promise<{
    totalProjects: number;
    totalAgents: number;
    enabledAgents: number;
    averageAgentsPerProject: number;
  }> {
    const configs = Array.from(this.configs.values());
    
    const totalProjects = configs.length;
    const totalAgents = configs.reduce((sum, config) => sum + config.agents.length, 0);
    const enabledAgents = configs.reduce((sum, config) => 
      sum + config.agents.filter(agent => agent.enabled).length, 0
    );
    const averageAgentsPerProject = totalProjects > 0 ? totalAgents / totalProjects : 0;
    
    return {
      totalProjects,
      totalAgents,
      enabledAgents,
      averageAgentsPerProject
    };
  }
}
