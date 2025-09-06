/**
 * Anthropic Client Integration
 * 
 * Integrazione con l'SDK Anthropic per Sonnet 4
 * Basato sulla documentazione ufficiale Claude Code SDK
 * https://docs.anthropic.com/it/docs/claude-code/sdk/sdk-typescript
 */

import { ClaudeCode } from '@anthropic-ai/claude-code';
import { get_encoding } from 'tiktoken';

export interface AnthropicConfig {
  apiKey: string;
  baseURL?: string;
  timeout?: number;
  maxRetries?: number;
}

export interface TaskContext {
  projectPath: string;
  taskDescription: string;
  complexity: 'low' | 'medium' | 'high' | 'critical';
  domain: string;
  estimatedTokens: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
}

export interface Sonnet4Response {
  content: string;
  usage: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  model: string;
  finishReason: string;
}

export class AnthropicClient {
  private client: ClaudeCode;
  private config: AnthropicConfig;
  private enc = get_encoding('cl100k_base');

  constructor(config: AnthropicConfig) {
    this.config = {
      timeout: 60000,
      maxRetries: 3,
      ...config
    };

    this.client = new ClaudeCode({
      apiKey: this.config.apiKey,
      baseURL: this.config.baseURL,
      timeout: this.config.timeout,
      maxRetries: this.config.maxRetries
    });
  }

  /**
   * Calcola il numero di token per un messaggio
   */
  private calculateTokenCount(content: string): number {
    return this.enc.encode(content).length;
  }

  /**
   * Prepara il sistema prompt per Sonnet 4
   */
  private prepareSystemPrompt(context: TaskContext): string {
    return `Sei Sonnet 4, l'orchestratore principale e agente per task critici del sistema CTIR.

CONTESTO PROGETTO:
- Percorso: ${context.projectPath}
- Dominio: ${context.domain}
- Complessità: ${context.complexity}
- Livello di Rischio: ${context.riskLevel}
- Token Stimati: ${context.estimatedTokens}

RUOLO:
- Orchestratore principale per task critici e architettura
- Gestore di progetti, piani di sviluppo e roadmap
- Responsabile per debug sensibili e task ad alto rischio
- Coordinatore per routing intelligente verso agenti specializzati

COMPORTAMENTO:
- Analizza il task con precisione e fornisci soluzioni robuste
- Se il task richiede specializzazione, delega agli agenti appropriati
- Mantieni sempre il controllo architetturale e la supervisione
- Fornisci feedback dettagliato e actionable

DIRETTIVE:
- Non utilizzare placeholder, stub o implementazioni incomplete
- Ogni soluzione deve essere production-ready
- Documenta sempre le decisioni architetturali
- Mantieni coerenza con le best practices del progetto`;
  }

  /**
   * Prepara i tool per Sonnet 4 secondo l'API Claude Code
   */
  private prepareTools() {
    return [
      {
        name: 'route_to_agent',
        description: 'Delega un task a un agente specializzato OpenRouter',
        inputSchema: {
          type: 'object',
          properties: {
            agent: {
              type: 'string',
              enum: ['technical_lead', 'prototyping', 'research', 'multilang', 'efficiency'],
              description: 'Tipo di agente specializzato'
            },
            task: {
              type: 'string',
              description: 'Descrizione dettagliata del task da delegare'
            },
            context: {
              type: 'object',
              description: 'Contesto aggiuntivo per l\'agente'
            }
          },
          required: ['agent', 'task']
        }
      },
      {
        name: 'create_project_plan',
        description: 'Crea un piano di sviluppo per un nuovo progetto',
        inputSchema: {
          type: 'object',
          properties: {
            projectType: {
              type: 'string',
              enum: ['python_web', 'ml', 'nodejs_api', 'vue_frontend', 'flask_backend'],
              description: 'Tipo di progetto da creare'
            },
            requirements: {
              type: 'array',
              items: { type: 'string' },
              description: 'Requisiti specifici del progetto'
            },
            timeline: {
              type: 'string',
              description: 'Timeline stimata per il progetto'
            }
          },
          required: ['projectType', 'requirements']
        }
      },
      {
        name: 'analyze_architecture',
        description: 'Analizza e valuta l\'architettura di un progetto esistente',
        inputSchema: {
          type: 'object',
          properties: {
            projectPath: {
              type: 'string',
              description: 'Percorso del progetto da analizzare'
            },
            focusAreas: {
              type: 'array',
              items: { type: 'string' },
              description: 'Aree specifiche su cui concentrarsi'
            }
          },
          required: ['projectPath']
        }
      },
      {
        name: 'debug_critical_issue',
        description: 'Gestisce debug di problemi critici nel progetto',
        inputSchema: {
          type: 'object',
          properties: {
            issue: {
              type: 'string',
              description: 'Descrizione del problema critico'
            },
            errorLogs: {
              type: 'string',
              description: 'Log degli errori disponibili'
            },
            context: {
              type: 'object',
              description: 'Contesto aggiuntivo del problema'
            }
          },
          required: ['issue']
        }
      }
    ];
  }

  /**
   * Esegue una chiamata a Sonnet 4 usando l'API Claude Code
   */
  async executeTask(
    taskDescription: string,
    context: TaskContext,
    conversationHistory: any[] = []
  ): Promise<Sonnet4Response> {
    try {
      const systemPrompt = this.prepareSystemPrompt(context);
      const tools = this.prepareTools();

      const messages = [
        ...conversationHistory,
        {
          role: 'user',
          content: taskDescription
        }
      ];

      const response = await this.client.chat({
        model: 'claude-3-5-sonnet-20241022',
        maxTokens: 4096,
        temperature: 0.1,
        system: systemPrompt,
        messages,
        tools
      });

      return {
        content: response.content,
        usage: {
          inputTokens: response.usage?.inputTokens || 0,
          outputTokens: response.usage?.outputTokens || 0,
          totalTokens: (response.usage?.inputTokens || 0) + (response.usage?.outputTokens || 0)
        },
        model: response.model || 'claude-3-5-sonnet-20241022',
        finishReason: response.finishReason || 'unknown'
      };

    } catch (error) {
      console.error('Errore nella chiamata a Sonnet 4:', error);
      throw new Error(`Fallimento chiamata Sonnet 4: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Verifica la connessione con Anthropic usando Claude Code API
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.client.chat({
        model: 'claude-3-5-sonnet-20241022',
        maxTokens: 10,
        messages: [{ role: 'user', content: 'test' }]
      });

      return response !== null;
    } catch (error) {
      console.error('Health check Anthropic fallito:', error);
      return false;
    }
  }

  /**
   * Stima i costi per una chiamata
   */
  estimateCost(inputTokens: number, outputTokens: number): number {
    // Prezzi Sonnet 4 (aggiornati al 2025)
    const inputCostPer1K = 0.003; // $3 per 1M token
    const outputCostPer1K = 0.015; // $15 per 1M token

    const inputCost = (inputTokens / 1000) * inputCostPer1K;
    const outputCost = (outputTokens / 1000) * outputCostPer1K;

    return inputCost + outputCost;
  }

  /**
   * Ottiene informazioni sul modello
   */
  getModelInfo() {
    return {
      name: 'claude-3-5-sonnet-20241022',
      maxTokens: 200000,
      contextWindow: 200000,
      capabilities: [
        'text_generation',
        'code_generation',
        'reasoning',
        'tool_use',
        'function_calling'
      ],
      pricing: {
        input: '$3 per 1M token',
        output: '$15 per 1M token'
      }
    };
  }
}

/**
 * Factory per creare istanze AnthropicClient
 */
export class AnthropicClientFactory {
  static create(config: AnthropicConfig): AnthropicClient {
    return new AnthropicClient(config);
  }

  static createFromEnv(): AnthropicClient {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY non trovata nelle variabili d\'ambiente');
    }

    return new AnthropicClient({
      apiKey,
      baseURL: process.env.ANTHROPIC_BASE_URL,
      timeout: parseInt(process.env.ANTHROPIC_TIMEOUT || '60000'),
      maxRetries: parseInt(process.env.ANTHROPIC_MAX_RETRIES || '3')
    });
  }
}
