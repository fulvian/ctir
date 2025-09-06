import { logger } from "@/utils/logger";
import { ClaudeSessionMonitor, OpenRouterConfig } from "./claude-session-monitor";

export interface MCPModelService {
  name: string;
  provider: string;
  model: string;
  capabilities: string[];
  status: 'active' | 'inactive' | 'error';
  lastUsed?: Date;
  usageCount: number;
}

export interface MCPModelRequest {
  model: string;
  messages: any[];
  maxTokens?: number;
  temperature?: number;
  stream?: boolean;
}

export interface MCPModelResponse {
  success: boolean;
  content?: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  error?: string;
  model?: string;
}

export class MCPModelServiceManager {
  private services: Map<string, MCPModelService> = new Map();
  private sessionMonitor: ClaudeSessionMonitor;
  private requestHistory: Map<string, Date[]> = new Map();

  constructor(openRouterConfig: OpenRouterConfig, claudeApiKey?: string) {
    this.sessionMonitor = new ClaudeSessionMonitor(openRouterConfig, claudeApiKey);
    this.initializeServices();
  }

  /**
   * Inizializza i servizi MCP disponibili
   */
  private initializeServices(): void {
    // Servizio Claude (primario)
    this.services.set('claude-sonnet', {
      name: 'Claude Sonnet 4',
      provider: 'anthropic',
      model: 'claude-3-5-sonnet-20241022',
      capabilities: ['coding', 'analysis', 'planning', 'debugging'],
      status: 'active',
      usageCount: 0
    });

    // Servizio Claude Haiku (background)
    this.services.set('claude-haiku', {
      name: 'Claude Haiku',
      provider: 'anthropic',
      model: 'claude-3-5-haiku-20241022',
      capabilities: ['simple-tasks', 'formatting', 'background'],
      status: 'active',
      usageCount: 0
    });

    // Servizi OpenRouter
    this.services.set('openrouter-claude', {
      name: 'OpenRouter Claude',
      provider: 'openrouter',
      model: 'anthropic/claude-3.5-sonnet',
      capabilities: ['coding', 'analysis', 'planning', 'debugging'],
      status: 'active',
      usageCount: 0
    });

    this.services.set('openrouter-llama', {
      name: 'OpenRouter Llama',
      provider: 'openrouter',
      model: 'meta-llama/llama-3.1-8b-instruct',
      capabilities: ['general', 'simple-coding'],
      status: 'active',
      usageCount: 0
    });

    this.services.set('openrouter-gemini', {
      name: 'OpenRouter Gemini',
      provider: 'openrouter',
      model: 'google/gemini-pro-1.5',
      capabilities: ['analysis', 'reasoning', 'multimodal'],
      status: 'active',
      usageCount: 0
    });

    logger.info("MCP Model Services initialized", { 
      serviceCount: this.services.size,
      services: Array.from(this.services.keys())
    });
  }

  /**
   * Seleziona il servizio MCP appropriato per una richiesta
   */
  async selectService(request: MCPModelRequest, context?: any): Promise<MCPModelService | null> {
    try {
      // Verifica lo stato della sessione Claude
      const sessionStatus = await this.sessionMonitor.checkClaudeSessionStatus();
      
      // Se Claude è disponibile, preferisci i servizi Claude
      if (sessionStatus.isActive && !sessionStatus.tokenLimitReached) {
        const claudeService = this.selectClaudeService(request, context);
        if (claudeService) {
          return claudeService;
        }
      }

      // Fallback su OpenRouter
      return this.selectOpenRouterService(request, context);
    } catch (error) {
      logger.error("Error selecting MCP service", { error });
      return null;
    }
  }

  /**
   * Seleziona un servizio Claude appropriato
   */
  private selectClaudeService(request: MCPModelRequest, context?: any): MCPModelService | null {
    // Determina il tipo di task dal contesto
    const taskType = this.detectTaskType(request, context);
    
    switch (taskType) {
      case 'coding':
      case 'debugging':
      case 'planning':
        return this.services.get('claude-sonnet') || null;
      case 'simple':
      case 'formatting':
        return this.services.get('claude-haiku') || null;
      default:
        return this.services.get('claude-sonnet') || null;
    }
  }

  /**
   * Seleziona un servizio OpenRouter appropriato
   */
  private selectOpenRouterService(request: MCPModelRequest, context?: any): MCPModelService | null {
    const taskType = this.detectTaskType(request, context);
    
    switch (taskType) {
      case 'coding':
      case 'debugging':
      case 'planning':
        return this.services.get('openrouter-claude') || null;
      case 'analysis':
      case 'reasoning':
        return this.services.get('openrouter-gemini') || null;
      default:
        return this.services.get('openrouter-llama') || null;
    }
  }

  /**
   * Rileva il tipo di task dalla richiesta
   */
  private detectTaskType(request: MCPModelRequest, context?: any): string {
    const messages = request.messages || [];
    const lastMessage = messages[messages.length - 1];
    const content = lastMessage?.content || "";
    
    if (typeof content === 'string') {
      const lowerContent = content.toLowerCase();
      
      if (lowerContent.includes('code') || lowerContent.includes('function') || lowerContent.includes('class')) {
        return 'coding';
      }
      if (lowerContent.includes('bug') || lowerContent.includes('error') || lowerContent.includes('fix')) {
        return 'debugging';
      }
      if (lowerContent.includes('plan') || lowerContent.includes('design') || lowerContent.includes('architecture')) {
        return 'planning';
      }
      if (lowerContent.includes('analyze') || lowerContent.includes('review') || lowerContent.includes('explain')) {
        return 'analysis';
      }
      if (lowerContent.includes('reason') || lowerContent.includes('logic') || lowerContent.includes('think')) {
        return 'reasoning';
      }
    }
    
    return 'simple';
  }

  /**
   * Esegue una richiesta usando un servizio MCP
   */
  async executeRequest(request: MCPModelRequest, context?: any): Promise<MCPModelResponse> {
    try {
      const service = await this.selectService(request, context);
      
      if (!service) {
        return {
          success: false,
          error: "No suitable MCP service available"
        };
      }

      // Aggiorna le statistiche del servizio
      this.updateServiceStats(service);
      
      // Esegui la richiesta
      const response = await this.callService(service, request);
      
      logger.info("MCP service request executed", {
        service: service.name,
        success: response.success,
        tokens: response.usage?.totalTokens
      });

      return response;
    } catch (error) {
      logger.error("Error executing MCP request", { error });
      return {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      };
    }
  }

  /**
   * Chiama un servizio specifico
   */
  private async callService(service: MCPModelService, request: MCPModelRequest): Promise<MCPModelResponse> {
    try {
      if (service.provider === 'anthropic') {
        return await this.callAnthropicService(service, request);
      } else if (service.provider === 'openrouter') {
        return await this.callOpenRouterService(service, request);
      } else {
        throw new Error(`Unsupported provider: ${service.provider}`);
      }
    } catch (error) {
      // Marca il servizio come errore temporaneamente
      service.status = 'error';
      throw error;
    }
  }

  /**
   * Chiama il servizio Anthropic
   */
  private async callAnthropicService(service: MCPModelService, request: MCPModelRequest): Promise<MCPModelResponse> {
    const apiKey = process.env.CLAUDE_API_KEY;
    if (!apiKey) {
      throw new Error("Claude API key not configured");
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: service.model,
        max_tokens: request.maxTokens || 4000,
        messages: request.messages,
        temperature: request.temperature || 0.7
      })
    });

    if (!response.ok) {
      throw new Error(`Anthropic API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      content: data.content?.[0]?.text || "",
      usage: {
        promptTokens: data.usage?.input_tokens || 0,
        completionTokens: data.usage?.output_tokens || 0,
        totalTokens: data.usage?.input_tokens + data.usage?.output_tokens || 0
      },
      model: service.model
    };
  }

  /**
   * Chiama il servizio OpenRouter
   */
  private async callOpenRouterService(service: MCPModelService, request: MCPModelRequest): Promise<MCPModelResponse> {
    const apiKey = process.env.OPEN_ROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("OpenRouter API key not configured");
    }

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "HTTP-Referer": "https://ctir.local",
        "X-Title": "CTIR MCP Service"
      },
      body: JSON.stringify({
        model: service.model,
        messages: request.messages,
        max_tokens: request.maxTokens || 4000,
        temperature: request.temperature || 0.7,
        stream: request.stream || false
      })
    });

    if (!response.ok) {
      throw new Error(`OpenRouter API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    
    return {
      success: true,
      content: data.choices?.[0]?.message?.content || "",
      usage: {
        promptTokens: data.usage?.prompt_tokens || 0,
        completionTokens: data.usage?.completion_tokens || 0,
        totalTokens: data.usage?.total_tokens || 0
      },
      model: service.model
    };
  }

  /**
   * Aggiorna le statistiche del servizio
   */
  private updateServiceStats(service: MCPModelService): void {
    service.lastUsed = new Date();
    service.usageCount++;
    service.status = 'active';
    
    // Traccia la cronologia delle richieste
    const history = this.requestHistory.get(service.name) || [];
    history.push(new Date());
    
    // Mantieni solo le ultime 100 richieste
    if (history.length > 100) {
      history.splice(0, history.length - 100);
    }
    
    this.requestHistory.set(service.name, history);
  }

  /**
   * Ottiene le statistiche dei servizi
   */
  getServiceStats(): any {
    const stats: any = {};
    
    for (const [name, service] of this.services) {
      const history = this.requestHistory.get(name) || [];
      const recentRequests = history.filter(date => 
        Date.now() - date.getTime() < 3600000 // Ultima ora
      ).length;
      
      stats[name] = {
        ...service,
        recentRequests,
        totalRequests: history.length
      };
    }
    
    return stats;
  }

  /**
   * Ottiene lo stato della sessione Claude
   */
  async getSessionStatus() {
    return await this.sessionMonitor.checkClaudeSessionStatus();
  }
}
