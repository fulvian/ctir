// Sonnet 4 Master Orchestrator - Gestione task critici e coordinamento agenti
import { ProjectContext } from './project-detector';
import { TaskClassification, RoutingStrategy, TaskCategory, RiskLevel } from './task-classifier';
import { AnthropicClient, AnthropicClientFactory, TaskContext, Sonnet4Response } from '../integrations/anthropic-client';
import { ClaudeCodeLimitsManager } from './claude-limits-manager';

export interface TaskResult {
  success: boolean;
  result?: string;
  error?: string;
  agentUsed: string;
  tokensUsed: number;
  executionTime: number;
  metadata?: Record<string, any>;
}

export interface OrchestrationMetrics {
  totalTasks: number;
  tasksByStrategy: Record<RoutingStrategy, number>;
  successRate: number;
  averageExecutionTime: number;
  totalTokensUsed: number;
}

export class Sonnet4Orchestrator {
  private logger = console; // TODO: Replace with proper logger
  private anthropicClient: AnthropicClient;
  private limitsManager: ClaudeCodeLimitsManager;
  private metrics: OrchestrationMetrics = {
    totalTasks: 0,
    tasksByStrategy: {} as Record<RoutingStrategy, number>,
    successRate: 0,
    averageExecutionTime: 0,
    totalTokensUsed: 0
  };

  constructor(anthropicApiKey: string, planType: 'pro' | 'max' | 'max-plus' = 'pro') {
    this.anthropicClient = AnthropicClientFactory.createFromEnv();
    this.limitsManager = new ClaudeCodeLimitsManager(planType);
  }

  async handleTask(task: string, context: ProjectContext): Promise<TaskResult> {
    const startTime = Date.now();
    this.logger.log(`🎭 Sonnet 4 Orchestrator handling task: ${task.substring(0, 100)}...`);
    
    try {
      // Verifica limiti prima di procedere
      const estimatedTokens = this.estimateTaskTokens(task, context);
      const canExecute = this.limitsManager.canExecuteTask(estimatedTokens, 1);
      
      if (!canExecute) {
        const limitStatus = this.limitsManager.getLimitStatus();
        this.logger.warn(`⚠️ Limite Claude Code raggiunto: ${limitStatus.recommendations.join(', ')}`);
        
        return {
          success: false,
          error: `Limite Claude Code raggiunto. ${limitStatus.recommendations.join(', ')}`,
          agentUsed: 'sonnet4-orchestrator',
          tokensUsed: 0,
          executionTime: Date.now() - startTime,
          metadata: {
            limitStatus,
            nextResetTime: this.limitsManager.getOptimalResetTime()
          }
        };
      }
      
      // 1. Classify task
      const { TaskClassifier } = await import('./task-classifier');
      const classifier = new TaskClassifier();
      const classification = await classifier.analyze(task, context);
      
      // 2. Route based on classification
      const result = await this.routeTask(task, classification, context);
      
      // 3. Registra utilizzo nei limiti
      this.limitsManager.recordPromptUsage(result.tokensUsed, classification.complexity);
      
      // 4. Update metrics
      this.updateMetrics(classification.recommendedStrategy, result, Date.now() - startTime);
      
      this.logger.log(`✅ Task completed using ${result.agentUsed} (${result.executionTime}ms)`);
      return result;
      
    } catch (error) {
      this.logger.error(`❌ Task failed: ${error}`);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        agentUsed: 'sonnet4',
        tokensUsed: 0,
        executionTime: Date.now() - startTime
      };
    }
  }

  /**
   * Stima i token necessari per un task
   */
  private estimateTaskTokens(task: string, context: ProjectContext): number {
    // Stima basica: ~4 caratteri per token
    const taskTokens = Math.ceil(task.length / 4);
    
    // Aggiungi token per il contesto del progetto
    const contextTokens = Math.ceil(context.projectPath.length / 4);
    
    // Aggiungi token per la complessità del progetto
    const complexityTokens = context.projectType === 'python' ? 500 : 300;
    
    return taskTokens + contextTokens + complexityTokens;
  }

  /**
   * Ottiene il report dei limiti attuali
   */
  getLimitsReport(): string {
    return this.limitsManager.getLimitsReport();
  }

  /**
   * Ottiene lo stato dei limiti
   */
  getLimitsStatus() {
    return this.limitsManager.getLimitStatus();
  }

  private async routeTask(
    task: string, 
    classification: TaskClassification, 
    context: ProjectContext
  ): Promise<TaskResult> {
    
    this.logger.log(`🔀 Routing task: ${classification.category} -> ${classification.recommendedStrategy}`);
    
    switch (classification.recommendedStrategy) {
      case RoutingStrategy.SONNET4_DIRECT:
        return await this.executeWithSonnet4(task, classification, context);
        
      case RoutingStrategy.MCP_TECHNICAL:
        return await this.delegateToAgent(task, classification, 'technical', context);
        
      case RoutingStrategy.MCP_PROTOTYPING:
        return await this.delegateToAgent(task, classification, 'prototyping', context);
        
      case RoutingStrategy.MCP_RESEARCH:
        return await this.delegateToAgent(task, classification, 'research', context);
        
      case RoutingStrategy.MCP_MULTILANG:
        return await this.delegateToAgent(task, classification, 'multilang', context);
        
      case RoutingStrategy.MCP_EFFICIENCY:
        return await this.delegateToAgent(task, classification, 'efficiency', context);
        
      default:
        return await this.executeWithSonnet4(task, classification, context);
    }
  }

  private async executeWithSonnet4(
    task: string, 
    classification: TaskClassification, 
    context: ProjectContext
  ): Promise<TaskResult> {
    this.logger.log(`🎭 Executing task with Sonnet 4: ${classification.category}`);
    
    try {
      const taskContext: TaskContext = {
        projectPath: context.projectPath,
        taskDescription: task,
        complexity: classification.complexity,
        domain: classification.domain,
        estimatedTokens: classification.estimatedTokens,
        riskLevel: classification.riskLevel
      };

      const response = await this.anthropicClient.executeTask(task, taskContext);
      
      return {
        success: true,
        result: response.content,
        agentUsed: 'sonnet4',
        tokensUsed: response.usage.totalTokens,
        executionTime: 0, // Will be set by caller
        metadata: {
          classification,
          context: context.projectPath,
          model: response.model,
          finishReason: response.finishReason
        }
      };
    } catch (error) {
      this.logger.error('❌ Sonnet 4 execution failed:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        agentUsed: 'sonnet4',
        tokensUsed: 0,
        executionTime: 0
      };
    }
  }

  private async delegateToAgent(
    task: string, 
    classification: TaskClassification, 
    agentType: string, 
    context: ProjectContext
  ): Promise<TaskResult> {
    
    this.logger.log(`🤖 Delegating to ${agentType} agent`);
    
    try {
      // This would integrate with MCP Router
      const { MCPRouter } = await import('./mcp-router');
      const mcpRouter = new MCPRouter();
      
      const result = await mcpRouter.delegateTask(task, classification, agentType, context);
      
      return {
        success: true,
        result: result.response,
        agentUsed: agentType,
        tokensUsed: result.tokensUsed,
        executionTime: 0, // Will be set by caller
        metadata: {
          category: classification.category,
          complexity: classification.complexity,
          agentType,
          model: result.model
        }
      };
      
    } catch (error) {
      // Fallback to Sonnet 4 if agent fails
      this.logger.warn(`⚠️ Agent ${agentType} failed, falling back to Sonnet 4`);
      return await this.executeWithSonnet4(task, classification, context);
    }
  }

  private async processWithSonnet4(
    task: string, 
    classification: TaskClassification, 
    context: ProjectContext
  ): Promise<string> {
    
    // This is a placeholder for actual Sonnet 4 integration
    // In a real implementation, this would:
    // 1. Use Anthropic SDK to call Sonnet 4
    // 2. Pass task context and project information
    // 3. Handle the response appropriately
    
    this.logger.log(`🧠 Sonnet 4 processing: ${classification.category}`);
    
    // Simulate processing time
    await new Promise(resolve => setTimeout(resolve, 100));
    
    // Generate contextual response
    const response = this.generateContextualResponse(task, classification, context);
    
    return response;
  }

  private generateContextualResponse(
    task: string, 
    classification: TaskClassification, 
    context: ProjectContext
  ): string {
    
    const responses = {
      [TaskCategory.ARCHITECTURE_DESIGN]: `I'll design the architecture for this project. Based on the requirements, I recommend a modular approach with clear separation of concerns.`,
      [TaskCategory.PROJECT_CREATION]: `I'll create a new project structure with best practices and proper organization.`,
      [TaskCategory.COMPLEX_DEBUGGING]: `I'll analyze this complex debugging issue systematically, examining the error patterns and root causes.`,
      [TaskCategory.INTEGRATION_WORK]: `I'll handle this integration work, ensuring proper error handling and data flow.`,
      [TaskCategory.PERFORMANCE_OPT]: `I'll optimize the performance by identifying bottlenecks and implementing efficient solutions.`,
      [TaskCategory.RESEARCH_ANALYSIS]: `I'll conduct thorough research and analysis to provide comprehensive insights.`
    };
    
    return responses[classification.category] || `I'll handle this task with my expertise in ${classification.category}.`;
  }

  private updateMetrics(strategy: RoutingStrategy, result: TaskResult, executionTime: number): void {
    this.metrics.totalTasks++;
    
    // Update strategy counts
    if (!this.metrics.tasksByStrategy[strategy]) {
      this.metrics.tasksByStrategy[strategy] = 0;
    }
    this.metrics.tasksByStrategy[strategy]++;
    
    // Update success rate
    const successfulTasks = Object.values(this.metrics.tasksByStrategy).reduce((sum, count) => sum + count, 0);
    this.metrics.successRate = successfulTasks / this.metrics.totalTasks;
    
    // Update average execution time
    this.metrics.averageExecutionTime = 
      (this.metrics.averageExecutionTime * (this.metrics.totalTasks - 1) + executionTime) / this.metrics.totalTasks;
    
    // Update total tokens
    this.metrics.totalTokensUsed += result.tokensUsed;
  }

  getMetrics(): OrchestrationMetrics {
    return { ...this.metrics };
  }

  resetMetrics(): void {
    this.metrics = {
      totalTasks: 0,
      tasksByStrategy: {} as Record<RoutingStrategy, number>,
      successRate: 0,
      averageExecutionTime: 0,
      totalTokensUsed: 0
    };
  }

  // Specialized methods for different task types
  async handleArchitectureTask(task: string, context: ProjectContext): Promise<TaskResult> {
    this.logger.log('🏗️ Handling architecture task with Sonnet 4');
    
    const classification: TaskClassification = {
      taskId: 'arch-' + Date.now(),
      description: task,
      category: TaskCategory.ARCHITECTURE_DESIGN,
      complexity: 0.8,
      estimatedTokens: 4000,
      riskLevel: RiskLevel.CRITICAL,
      domainKnowledge: [],
      recommendedStrategy: RoutingStrategy.SONNET4_DIRECT,
      confidence: 0.9,
      reasoning: 'Architecture tasks require Sonnet 4 expertise'
    };
    
    return await this.handleCriticalTask(task, classification, context);
  }

  async handleProjectCreationTask(task: string, context: ProjectContext): Promise<TaskResult> {
    this.logger.log('🚀 Handling project creation task with Sonnet 4');
    
    const classification: TaskClassification = {
      taskId: 'create-' + Date.now(),
      description: task,
      category: TaskCategory.PROJECT_CREATION,
      complexity: 0.7,
      estimatedTokens: 3000,
      riskLevel: RiskLevel.CRITICAL,
      domainKnowledge: [],
      recommendedStrategy: RoutingStrategy.SONNET4_DIRECT,
      confidence: 0.9,
      reasoning: 'Project creation requires Sonnet 4 planning expertise'
    };
    
    return await this.handleCriticalTask(task, classification, context);
  }

  async handleComplexDebuggingTask(task: string, context: ProjectContext): Promise<TaskResult> {
    this.logger.log('🔍 Handling complex debugging task with Sonnet 4');
    
    const classification: TaskClassification = {
      taskId: 'debug-' + Date.now(),
      description: task,
      category: TaskCategory.COMPLEX_DEBUGGING,
      complexity: 0.6,
      estimatedTokens: 2500,
      riskLevel: RiskLevel.HIGH,
      domainKnowledge: [],
      recommendedStrategy: RoutingStrategy.SONNET4_DIRECT,
      confidence: 0.8,
      reasoning: 'Complex debugging requires Sonnet 4 analytical capabilities'
    };
    
    return await this.handleCriticalTask(task, classification, context);
  }
}
