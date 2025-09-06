import { logger } from "@/utils/logger";
import { execSync } from "child_process";
import fs from "fs/promises";
import path from "path";

export interface ClaudeSessionStatus {
  isActive: boolean;
  tokenLimitReached: boolean;
  timeWindowReached: boolean;
  resetTime?: Date;
  currentUsage?: {
    tokens: number;
    limit: number;
    percentage: number;
  };
  error?: string;
}

export interface OpenRouterConfig {
  apiKey: string;
  baseURL: string;
  models: {
    default: string;
    longContext: string;
    background: string;
  };
}

export class ClaudeSessionMonitor {
  private lastCheck: Date = new Date();
  private checkInterval: number = 30000; // 30 secondi
  private statusCache: ClaudeSessionStatus | null = null;

  constructor(
    private openRouterConfig: OpenRouterConfig,
    private claudeApiKey?: string
  ) {}

  /**
   * Verifica lo stato della sessione Claude
   */
  async checkClaudeSessionStatus(): Promise<ClaudeSessionStatus> {
    try {
      // Controlla se abbiamo una cache valida
      if (this.statusCache && this.isCacheValid()) {
        return this.statusCache;
      }

      const status = await this.performClaudeCheck();
      this.statusCache = status;
      this.lastCheck = new Date();
      
      logger.info("Claude session status checked", { status });
      return status;
    } catch (error) {
      logger.error("Error checking Claude session status", { error });
      return {
        isActive: false,
        tokenLimitReached: true,
        timeWindowReached: true,
        error: error instanceof Error ? error.message : "Unknown error"
      };
    }
  }

  /**
   * Determina quale modello usare basato sullo stato della sessione
   */
  async getRecommendedModel(): Promise<{
    provider: string;
    model: string;
    reason: string;
  }> {
    const status = await this.checkClaudeSessionStatus();
    
    if (status.isActive && !status.tokenLimitReached && !status.timeWindowReached) {
      return {
        provider: "anthropic",
        model: "claude-3-5-sonnet-20241022",
        reason: "Claude session active and within limits"
      };
    }

    // Fallback su OpenRouter
    return {
      provider: "openrouter",
      model: this.openRouterConfig.models.default,
      reason: `Claude unavailable: ${this.getUnavailabilityReason(status)}`
    };
  }

  /**
   * Configura il routing dinamico per Claude Code Router
   */
  async generateRouterConfig(): Promise<any> {
    const recommendedModel = await this.getRecommendedModel();
    
    return {
      Providers: [
        {
          name: "anthropic",
          apiKey: this.claudeApiKey || "ctir-proxy-token",
          models: [
            "claude-3-5-sonnet-20241022",
            "claude-3-5-haiku-20241022"
          ]
        },
        {
          name: "openrouter",
          apiKey: this.openRouterConfig.apiKey,
          baseURL: this.openRouterConfig.baseURL,
          models: [
            this.openRouterConfig.models.default,
            this.openRouterConfig.models.longContext,
            this.openRouterConfig.models.background
          ]
        }
      ],
      Router: {
        default: `${recommendedModel.provider},${recommendedModel.model}`,
        longContext: recommendedModel.provider === "anthropic" 
          ? "anthropic,claude-3-5-sonnet-20241022"
          : `openrouter,${this.openRouterConfig.models.longContext}`,
        background: recommendedModel.provider === "anthropic"
          ? "anthropic,claude-3-5-haiku-20241022"
          : `openrouter,${this.openRouterConfig.models.background}`,
        longContextThreshold: 60000
      },
      HOST: "localhost",
      PORT: 3001,
      LOG: true,
      LOG_LEVEL: "debug",
      // Configurazione dinamica basata sullo stato
      DYNAMIC_ROUTING: true,
      CURRENT_RECOMMENDED_MODEL: recommendedModel,
      LAST_STATUS_CHECK: this.lastCheck.toISOString()
    };
  }

  private async performClaudeCheck(): Promise<ClaudeSessionStatus> {
    try {
      // Prova a fare una chiamata di test a Claude
      const testResponse = await this.testClaudeConnection();
      
      if (testResponse.success) {
        return {
          isActive: true,
          tokenLimitReached: false,
          timeWindowReached: false,
          currentUsage: testResponse.usage
        };
      } else {
        return {
          isActive: false,
          tokenLimitReached: testResponse.tokenLimitReached || false,
          timeWindowReached: testResponse.timeWindowReached || false,
          resetTime: testResponse.resetTime,
          error: testResponse.error
        };
      }
    } catch (error) {
      return {
        isActive: false,
        tokenLimitReached: true,
        timeWindowReached: true,
        error: error instanceof Error ? error.message : "Connection failed"
      };
    }
  }

  private async testClaudeConnection(): Promise<{
    success: boolean;
    tokenLimitReached?: boolean;
    timeWindowReached?: boolean;
    resetTime?: Date;
    usage?: {
      tokens: number;
      limit: number;
      percentage: number;
    };
    error?: string;
  }> {
    try {
      // Simula una chiamata di test a Claude
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": this.claudeApiKey || "",
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model: "claude-3-5-sonnet-20241022",
          max_tokens: 10,
          messages: [{ role: "user", content: "test" }]
        })
      });

      if (response.ok) {
        const data = await response.json();
        return {
          success: true,
          usage: {
            tokens: data.usage?.input_tokens || 0,
            limit: 1000000, // Limite approssimativo
            percentage: ((data.usage?.input_tokens || 0) / 1000000) * 100
          }
        };
      } else if (response.status === 429) {
        // Rate limit raggiunto
        const retryAfter = response.headers.get("retry-after");
        return {
          success: false,
          tokenLimitReached: true,
          resetTime: retryAfter ? new Date(Date.now() + parseInt(retryAfter) * 1000) : undefined,
          error: "Rate limit exceeded"
        };
      } else {
        return {
          success: false,
          error: `HTTP ${response.status}: ${response.statusText}`
        };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Network error"
      };
    }
  }

  private isCacheValid(): boolean {
    return Date.now() - this.lastCheck.getTime() < this.checkInterval;
  }

  private getUnavailabilityReason(status: ClaudeSessionStatus): string {
    if (status.tokenLimitReached) return "Token limit reached";
    if (status.timeWindowReached) return "Time window limit reached";
    if (status.error) return `Error: ${status.error}`;
    return "Session inactive";
  }

  /**
   * Aggiorna la configurazione del router quando necessario
   */
  async updateRouterConfigIfNeeded(): Promise<boolean> {
    const currentConfig = await this.generateRouterConfig();
    const configPath = path.join(process.cwd(), "config.json");
    
    try {
      const existingConfig = JSON.parse(await fs.readFile(configPath, "utf-8"));
      
      // Confronta la configurazione corrente con quella esistente
      if (JSON.stringify(existingConfig.Router) !== JSON.stringify(currentConfig.Router)) {
        await fs.writeFile(configPath, JSON.stringify(currentConfig, null, 2));
        logger.info("Router configuration updated", { 
          newConfig: currentConfig.Router,
          reason: currentConfig.CURRENT_RECOMMENDED_MODEL.reason
        });
        return true;
      }
      
      return false;
    } catch (error) {
      logger.error("Error updating router configuration", { error });
      return false;
    }
  }
}
