import { logger } from "@/utils/logger";
import { ClaudeSessionMonitor, OpenRouterConfig } from "./claude-session-monitor";

/**
 * Custom Router per Claude Code Router
 * Implementa la logica di routing dinamica basata sullo stato della sessione Claude
 */
export class CTIRCustomRouter {
  private sessionMonitor: ClaudeSessionMonitor;
  private lastRouterUpdate: Date = new Date();
  private updateInterval: number = 60000; // 1 minuto

  constructor(
    private config: any,
    openRouterConfig: OpenRouterConfig,
    claudeApiKey?: string
  ) {
    this.sessionMonitor = new ClaudeSessionMonitor(openRouterConfig, claudeApiKey);
  }

  /**
   * Funzione principale del router personalizzato
   * Viene chiamata da Claude Code Router per ogni richiesta
   */
  async route(req: any, config: any): Promise<string | null> {
    try {
      // Aggiorna la configurazione del router se necessario
      await this.updateRouterConfigIfNeeded();

      // Determina il modello raccomandato
      const recommendedModel = await this.sessionMonitor.getRecommendedModel();
      
      logger.info("CTIR Custom Router decision", {
        recommendedModel,
        requestId: req.body?.id || "unknown",
        userMessage: this.extractUserMessage(req)
      });

      // Logica di routing basata sul tipo di task
      const taskType = this.detectTaskType(req);
      const model = this.selectModelForTask(taskType, recommendedModel);

      return model;
    } catch (error) {
      logger.error("Error in CTIR Custom Router", { error });
      // Fallback al router di default
      return null;
    }
  }

  /**
   * Aggiorna la configurazione del router se necessario
   */
  private async updateRouterConfigIfNeeded(): Promise<void> {
    const now = new Date();
    if (now.getTime() - this.lastRouterUpdate.getTime() > this.updateInterval) {
      const updated = await this.sessionMonitor.updateRouterConfigIfNeeded();
      if (updated) {
        this.lastRouterUpdate = now;
        logger.info("Router configuration updated via CTIR Custom Router");
      }
    }
  }

  /**
   * Estrae il messaggio dell'utente dalla richiesta
   */
  private extractUserMessage(req: any): string {
    try {
      const messages = req.body?.messages || [];
      const userMessage = messages.find((m: any) => m.role === "user");
      return userMessage?.content || "";
    } catch {
      return "";
    }
  }

  /**
   * Rileva il tipo di task dalla richiesta
   */
  private detectTaskType(req: any): 'coding' | 'analysis' | 'debugging' | 'planning' | 'general' {
    const userMessage = this.extractUserMessage(req).toLowerCase();
    
    if (userMessage.includes('code') || userMessage.includes('function') || userMessage.includes('class')) {
      return 'coding';
    }
    if (userMessage.includes('analyze') || userMessage.includes('review') || userMessage.includes('explain')) {
      return 'analysis';
    }
    if (userMessage.includes('bug') || userMessage.includes('error') || userMessage.includes('fix')) {
      return 'debugging';
    }
    if (userMessage.includes('plan') || userMessage.includes('design') || userMessage.includes('architecture')) {
      return 'planning';
    }
    
    return 'general';
  }

  /**
   * Seleziona il modello appropriato per il tipo di task
   */
  private selectModelForTask(
    taskType: string, 
    recommendedModel: { provider: string; model: string; reason: string }
  ): string {
    const { provider, model } = recommendedModel;

    // Se Claude è disponibile, usa Sonnet per task complessi
    if (provider === "anthropic") {
      switch (taskType) {
        case 'coding':
        case 'debugging':
        case 'planning':
          return "anthropic,claude-3-5-sonnet-20241022";
        case 'analysis':
          return "anthropic,claude-3-5-sonnet-20241022";
        default:
          return "anthropic,claude-3-5-haiku-20241022";
      }
    }

    // Fallback su OpenRouter con modelli appropriati
    switch (taskType) {
      case 'coding':
      case 'debugging':
        return "openrouter,anthropic/claude-3.5-sonnet";
      case 'analysis':
      case 'planning':
        return "openrouter,anthropic/claude-3.5-sonnet";
      default:
        return "openrouter,meta-llama/llama-3.1-8b-instruct";
    }
  }

  /**
   * Ottiene lo stato corrente del monitor della sessione
   */
  async getSessionStatus() {
    return await this.sessionMonitor.checkClaudeSessionStatus();
  }

  /**
   * Forza un aggiornamento della configurazione del router
   */
  async forceUpdateRouterConfig(): Promise<boolean> {
    this.lastRouterUpdate = new Date(0); // Reset timestamp per forzare l'aggiornamento
    return await this.sessionMonitor.updateRouterConfigIfNeeded();
  }
}

/**
 * Funzione di esportazione per Claude Code Router
 * Deve essere esportata come modulo per essere utilizzata da CCR
 */
export default async function customRouter(req: any, config: any): Promise<string | null> {
  try {
    // Configurazione OpenRouter dal config
    const openRouterConfig: OpenRouterConfig = {
      apiKey: process.env.OPEN_ROUTER_API_KEY || "",
      baseURL: "https://openrouter.ai/api/v1",
      models: {
        default: "anthropic/claude-3.5-sonnet",
        longContext: "anthropic/claude-3.5-sonnet",
        background: "meta-llama/llama-3.1-8b-instruct"
      }
    };

    const router = new CTIRCustomRouter(
      config,
      openRouterConfig,
      process.env.CLAUDE_API_KEY
    );

    return await router.route(req, config);
  } catch (error) {
    logger.error("Error in custom router function", { error });
    return null; // Fallback al router di default
  }
}
