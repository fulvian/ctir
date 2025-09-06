// OpenRouter Client - Integrazione con OpenRouter API
export interface OpenRouterMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface OpenRouterRequest {
  model: string;
  messages: OpenRouterMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
}

export interface OpenRouterResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    message: {
      role: string;
      content: string;
    };
    finish_reason: string;
  }>;
  usage: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface OpenRouterError {
  error: {
    message: string;
    type: string;
    code: string;
  };
}

export class OpenRouterClient {
  private apiKey: string;
  private baseUrl: string = 'https://openrouter.ai/api/v1';
  private logger = console; // TODO: Replace with proper logger
  private rateLimiter: Map<string, number> = new Map();

  constructor(apiKey: string) {
    this.apiKey = apiKey;
  }

  async chat(request: OpenRouterRequest): Promise<OpenRouterResponse> {
    try {
      this.logger.log(`📡 Calling OpenRouter API with model: ${request.model}`);
      
      // Check rate limits
      await this.checkRateLimit(request.model);
      
      // Make API call
      const response = await this.makeAPICall(request);
      
      // Update rate limiter
      this.updateRateLimit(request.model);
      
      this.logger.log(`✅ OpenRouter API call successful (${response.usage.total_tokens} tokens)`);
      return response;
      
    } catch (error) {
      this.logger.error(`❌ OpenRouter API call failed: ${error}`);
      throw error;
    }
  }

  private async makeAPICall(request: OpenRouterRequest): Promise<OpenRouterResponse> {
    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://ctir-enhanced.com',
        'X-Title': 'CTIR Enhanced'
      },
      body: JSON.stringify(request)
    });

    if (!response.ok) {
      const errorData: OpenRouterError = await response.json();
      throw new Error(`OpenRouter API error: ${errorData.error.message}`);
    }

    return await response.json();
  }

  private async checkRateLimit(model: string): Promise<void> {
    const now = Date.now();
    const lastCall = this.rateLimiter.get(model) || 0;
    const timeSinceLastCall = now - lastCall;
    
    // Minimum 1 second between calls for the same model
    if (timeSinceLastCall < 1000) {
      const waitTime = 1000 - timeSinceLastCall;
      this.logger.log(`⏳ Rate limiting: waiting ${waitTime}ms for model ${model}`);
      await new Promise(resolve => setTimeout(resolve, waitTime));
    }
  }

  private updateRateLimit(model: string): void {
    this.rateLimiter.set(model, Date.now());
  }

  async getModels(): Promise<Array<{
    id: string;
    name: string;
    description: string;
    pricing: {
      prompt: string;
      completion: string;
    };
  }>> {
    try {
      const response = await fetch(`${this.baseUrl}/models`, {
        headers: {
          'Authorization': `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`Failed to fetch models: ${response.statusText}`);
      }

      const data = await response.json();
      return data.data || [];
      
    } catch (error) {
      this.logger.error(`❌ Failed to fetch models: ${error}`);
      throw error;
    }
  }

  async getModelInfo(modelId: string): Promise<{
    id: string;
    name: string;
    description: string;
    pricing: {
      prompt: string;
      completion: string;
    };
    context_length: number;
    architecture: {
      modality: string;
      tokenizer: string;
      instruct_type: string;
    };
  } | null> {
    try {
      const models = await this.getModels();
      return models.find(model => model.id === modelId) || null;
      
    } catch (error) {
      this.logger.error(`❌ Failed to get model info: ${error}`);
      return null;
    }
  }

  async estimateCost(request: OpenRouterRequest): Promise<number> {
    try {
      const modelInfo = await this.getModelInfo(request.model);
      if (!modelInfo) {
        return 0;
      }

      // Estimate prompt tokens
      const promptText = request.messages.map(msg => msg.content).join(' ');
      const estimatedPromptTokens = Math.floor(promptText.length * 0.75);
      
      // Estimate completion tokens
      const estimatedCompletionTokens = request.max_tokens || 1000;
      
      // Calculate cost
      const promptCost = estimatedPromptTokens * parseFloat(modelInfo.pricing.prompt);
      const completionCost = estimatedCompletionTokens * parseFloat(modelInfo.pricing.completion);
      
      return promptCost + completionCost;
      
    } catch (error) {
      this.logger.error(`❌ Failed to estimate cost: ${error}`);
      return 0;
    }
  }

  async healthCheck(): Promise<{
    status: 'healthy' | 'unhealthy';
    models: number;
    lastCheck: Date;
    error?: string;
  }> {
    try {
      const models = await this.getModels();
      return {
        status: 'healthy',
        models: models.length,
        lastCheck: new Date()
      };
      
    } catch (error) {
      return {
        status: 'unhealthy',
        models: 0,
        lastCheck: new Date(),
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  // Utility methods for common operations
  async generateResponse(
    prompt: string,
    model: string,
    options?: {
      temperature?: number;
      maxTokens?: number;
      systemMessage?: string;
    }
  ): Promise<string> {
    const messages: OpenRouterMessage[] = [];
    
    if (options?.systemMessage) {
      messages.push({
        role: 'system',
        content: options.systemMessage
      });
    }
    
    messages.push({
      role: 'user',
      content: prompt
    });
    
    const request: OpenRouterRequest = {
      model,
      messages,
      temperature: options?.temperature || 0.7,
      max_tokens: options?.maxTokens || 1000
    };
    
    const response = await this.chat(request);
    return response.choices[0]?.message?.content || '';
  }

  async generateCode(
    description: string,
    language: string,
    model: string = 'qwen3-coder-480b-a35b'
  ): Promise<string> {
    const systemMessage = `You are an expert ${language} developer. Generate clean, efficient, and well-documented code.`;
    const prompt = `Generate ${language} code for: ${description}`;
    
    return await this.generateResponse(prompt, model, {
      systemMessage,
      temperature: 0.3,
      maxTokens: 2000
    });
  }

  async debugCode(
    code: string,
    error: string,
    language: string,
    model: string = 'qwen3-coder-480b-a35b'
  ): Promise<string> {
    const systemMessage = `You are an expert ${language} developer specializing in debugging. Analyze the code and error, then provide a solution.`;
    const prompt = `Debug this ${language} code:\n\n${code}\n\nError: ${error}`;
    
    return await this.generateResponse(prompt, model, {
      systemMessage,
      temperature: 0.2,
      maxTokens: 1500
    });
  }

  async optimizeCode(
    code: string,
    language: string,
    model: string = 'agentica/deepcoder-14b'
  ): Promise<string> {
    const systemMessage = `You are a performance optimization expert. Analyze the code and provide optimized versions focusing on efficiency and performance.`;
    const prompt = `Optimize this ${language} code for better performance:\n\n${code}`;
    
    return await this.generateResponse(prompt, model, {
      systemMessage,
      temperature: 0.2,
      maxTokens: 1500
    });
  }

  async researchTopic(
    topic: string,
    model: string = 'google/gemini-2.5-pro'
  ): Promise<string> {
    const systemMessage = `You are a research specialist. Provide comprehensive analysis and insights on the given topic.`;
    const prompt = `Research and analyze: ${topic}`;
    
    return await this.generateResponse(prompt, model, {
      systemMessage,
      temperature: 0.4,
      maxTokens: 2000
    });
  }

  async prototypeSolution(
    requirements: string,
    model: string = 'openai/gpt-oss-120b'
  ): Promise<string> {
    const systemMessage = `You are a rapid prototyping expert. Create quick, implementable solutions that can be iterated upon.`;
    const prompt = `Create a prototype solution for: ${requirements}`;
    
    return await this.generateResponse(prompt, model, {
      systemMessage,
      temperature: 0.7,
      maxTokens: 1500
    });
  }
}
