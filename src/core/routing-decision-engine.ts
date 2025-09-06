// Routing Decision Engine - Motore decisioni per routing ottimale
import { ProjectContext } from './project-detector';
import { TaskClassification, RoutingStrategy, TaskCategory, RiskLevel } from './task-classifier';

export interface RoutingDecision {
  strategy: RoutingStrategy;
  confidence: number;
  reasoning: string;
  estimatedCost: number;
  estimatedTime: number;
  fallbackStrategy?: RoutingStrategy;
}

export interface RoutingFactors {
  complexity: number;
  riskLevel: RiskLevel;
  tokenBudget: number;
  modelAvailability: Record<string, boolean>;
  historicalPerformance: Record<RoutingStrategy, number>;
  contextSize: number;
  userPreferences: UserPreferences;
}

export interface UserPreferences {
  preferSonnet4: boolean;
  preferLocalModels: boolean;
  maxCostPerTask: number;
  maxExecutionTime: number;
  qualityThreshold: number;
}

export class RoutingDecisionEngine {
  private logger = console; // TODO: Replace with proper logger
  private historicalData: Map<RoutingStrategy, number[]> = new Map();
  private userPreferences: UserPreferences = {
    preferSonnet4: false,
    preferLocalModels: false,
    maxCostPerTask: 0.10, // $0.10 per task
    maxExecutionTime: 30000, // 30 seconds
    qualityThreshold: 0.8
  };

  async decide(
    classification: TaskClassification, 
    context: ProjectContext,
    factors?: Partial<RoutingFactors>
  ): Promise<RoutingDecision> {
    
    this.logger.log(`🎯 Making routing decision for: ${classification.category}`);
    
    // Gather routing factors
    const routingFactors = await this.gatherRoutingFactors(classification, context, factors);
    
    // Calculate scores for each strategy
    const scores = await this.calculateStrategyScores(classification, routingFactors);
    
    // Select best strategy
    const bestStrategy = this.selectBestStrategy(scores, routingFactors);
    
    // Generate decision
    const decision = this.generateDecision(bestStrategy, classification, routingFactors);
    
    this.logger.log(`✅ Routing decision: ${decision.strategy} (confidence: ${decision.confidence.toFixed(2)})`);
    
    return decision;
  }

  private async gatherRoutingFactors(
    classification: TaskClassification,
    context: ProjectContext,
    providedFactors?: Partial<RoutingFactors>
  ): Promise<RoutingFactors> {
    
    // Check model availability
    const modelAvailability = await this.checkModelAvailability();
    
    // Get historical performance
    const historicalPerformance = this.getHistoricalPerformance();
    
    // Estimate context size
    const contextSize = await this.estimateContextSize(context);
    
    return {
      complexity: classification.complexity,
      riskLevel: classification.riskLevel,
      tokenBudget: this.estimateTokenBudget(),
      modelAvailability,
      historicalPerformance,
      contextSize,
      userPreferences: this.userPreferences,
      ...providedFactors
    };
  }

  private async calculateStrategyScores(
    classification: TaskClassification,
    factors: RoutingFactors
  ): Promise<Record<RoutingStrategy, number>> {
    
    const scores: Record<RoutingStrategy, number> = {} as Record<RoutingStrategy, number>;
    
    // Calculate score for each strategy
    for (const strategy of Object.values(RoutingStrategy)) {
      scores[strategy] = await this.calculateStrategyScore(strategy, classification, factors);
    }
    
    return scores;
  }

  private async calculateStrategyScore(
    strategy: RoutingStrategy,
    classification: TaskClassification,
    factors: RoutingFactors
  ): Promise<number> {
    
    let score = 0;
    
    // Base score by strategy
    const baseScores = {
      [RoutingStrategy.SONNET4_DIRECT]: 0.8,
      [RoutingStrategy.MCP_TECHNICAL]: 0.7,
      [RoutingStrategy.MCP_PROTOTYPING]: 0.6,
      [RoutingStrategy.MCP_RESEARCH]: 0.7,
      [RoutingStrategy.MCP_MULTILANG]: 0.6,
      [RoutingStrategy.MCP_EFFICIENCY]: 0.6
    };
    
    score += baseScores[strategy] * 0.3;
    
    // Complexity factor
    if (strategy === RoutingStrategy.SONNET4_DIRECT) {
      score += factors.complexity * 0.3; // Sonnet 4 excels at complex tasks
    } else {
      score += (1 - factors.complexity) * 0.2; // MCP agents better for simpler tasks
    }
    
    // Risk factor
    const riskMultipliers = {
      [RiskLevel.CRITICAL]: { [RoutingStrategy.SONNET4_DIRECT]: 0.3, [RoutingStrategy.MCP_TECHNICAL]: 0.2 },
      [RiskLevel.HIGH]: { [RoutingStrategy.SONNET4_DIRECT]: 0.2, [RoutingStrategy.MCP_TECHNICAL]: 0.1 },
      [RiskLevel.MEDIUM]: { [RoutingStrategy.SONNET4_DIRECT]: 0.1, [RoutingStrategy.MCP_PROTOTYPING]: 0.1 },
      [RiskLevel.LOW]: { [RoutingStrategy.MCP_PROTOTYPING]: 0.2, [RoutingStrategy.MCP_EFFICIENCY]: 0.1 }
    };
    
    const riskMultiplier = riskMultipliers[factors.riskLevel]?.[strategy] || 0;
    score += riskMultiplier;
    
    // Historical performance
    const historicalScore = factors.historicalPerformance[strategy] || 0.5;
    score += historicalScore * 0.2;
    
    // Model availability
    const modelAvailable = factors.modelAvailability[this.getModelForStrategy(strategy)] || false;
    if (!modelAvailable) {
      score *= 0.1; // Heavily penalize unavailable models
    }
    
    // User preferences
    if (factors.userPreferences.preferSonnet4 && strategy === RoutingStrategy.SONNET4_DIRECT) {
      score += 0.1;
    }
    
    if (factors.userPreferences.preferLocalModels && strategy !== RoutingStrategy.SONNET4_DIRECT) {
      score += 0.1;
    }
    
    // Cost factor
    const estimatedCost = this.estimateCost(strategy, classification);
    if (estimatedCost > factors.userPreferences.maxCostPerTask) {
      score *= 0.5; // Penalize expensive strategies
    }
    
    // Time factor
    const estimatedTime = this.estimateTime(strategy, classification);
    if (estimatedTime > factors.userPreferences.maxExecutionTime) {
      score *= 0.7; // Penalize slow strategies
    }
    
    return Math.min(score, 1.0);
  }

  private selectBestStrategy(
    scores: Record<RoutingStrategy, number>,
    factors: RoutingFactors
  ): RoutingStrategy {
    
    // Find strategy with highest score
    let bestStrategy = RoutingStrategy.SONNET4_DIRECT;
    let bestScore = 0;
    
    for (const [strategy, score] of Object.entries(scores)) {
      if (score > bestScore) {
        bestScore = score;
        bestStrategy = strategy as RoutingStrategy;
      }
    }
    
    // Ensure minimum quality threshold
    if (bestScore < factors.userPreferences.qualityThreshold) {
      this.logger.warn(`⚠️ Best strategy score ${bestScore.toFixed(2)} below threshold ${factors.userPreferences.qualityThreshold}`);
      return RoutingStrategy.SONNET4_DIRECT; // Fallback to Sonnet 4
    }
    
    return bestStrategy;
  }

  private generateDecision(
    strategy: RoutingStrategy,
    classification: TaskClassification,
    factors: RoutingFactors
  ): RoutingDecision {
    
    const confidence = this.calculateConfidence(strategy, classification, factors);
    const reasoning = this.generateReasoning(strategy, classification, factors);
    const estimatedCost = this.estimateCost(strategy, classification);
    const estimatedTime = this.estimateTime(strategy, classification);
    const fallbackStrategy = this.determineFallbackStrategy(strategy);
    
    return {
      strategy,
      confidence,
      reasoning,
      estimatedCost,
      estimatedTime,
      fallbackStrategy
    };
  }

  private calculateConfidence(
    strategy: RoutingStrategy,
    classification: TaskClassification,
    factors: RoutingFactors
  ): number {
    
    let confidence = classification.confidence;
    
    // Adjust confidence based on model availability
    const modelAvailable = factors.modelAvailability[this.getModelForStrategy(strategy)] || false;
    if (!modelAvailable) {
      confidence *= 0.3;
    }
    
    // Adjust confidence based on historical performance
    const historicalScore = factors.historicalPerformance[strategy] || 0.5;
    confidence = (confidence + historicalScore) / 2;
    
    // Adjust confidence based on complexity match
    if (strategy === RoutingStrategy.SONNET4_DIRECT && classification.complexity > 0.6) {
      confidence += 0.1;
    } else if (strategy !== RoutingStrategy.SONNET4_DIRECT && classification.complexity < 0.4) {
      confidence += 0.1;
    }
    
    return Math.min(confidence, 1.0);
  }

  private generateReasoning(
    strategy: RoutingStrategy,
    classification: TaskClassification,
    factors: RoutingFactors
  ): string {
    
    const reasons: string[] = [];
    
    // Strategy-specific reasoning
    switch (strategy) {
      case RoutingStrategy.SONNET4_DIRECT:
        reasons.push('Sonnet 4 selected for critical task handling');
        if (classification.complexity > 0.6) reasons.push('High complexity requires advanced reasoning');
        if (factors.riskLevel === RiskLevel.CRITICAL) reasons.push('Critical risk level requires Sonnet 4 expertise');
        break;
        
      case RoutingStrategy.MCP_TECHNICAL:
        reasons.push('Technical Lead agent selected for architecture/technical tasks');
        if (classification.category === TaskCategory.ARCHITECTURE_DESIGN) reasons.push('Architecture design requires technical expertise');
        break;
        
      case RoutingStrategy.MCP_PROTOTYPING:
        reasons.push('Prototyping agent selected for rapid development');
        if (classification.complexity < 0.3) reasons.push('Low complexity suitable for rapid prototyping');
        break;
        
      case RoutingStrategy.MCP_RESEARCH:
        reasons.push('Research agent selected for analysis tasks');
        if (classification.category === TaskCategory.RESEARCH_ANALYSIS) reasons.push('Research task requires analytical capabilities');
        break;
        
      case RoutingStrategy.MCP_MULTILANG:
        reasons.push('Multi-Language agent selected for cross-platform tasks');
        if (classification.domainKnowledge.length > 2) reasons.push('Multiple domains require multi-language expertise');
        break;
        
      case RoutingStrategy.MCP_EFFICIENCY:
        reasons.push('Efficiency agent selected for optimization tasks');
        if (classification.category === TaskCategory.PERFORMANCE_OPT) reasons.push('Performance optimization requires efficiency focus');
        break;
    }
    
    // Cost reasoning
    const estimatedCost = this.estimateCost(strategy, classification);
    if (estimatedCost < factors.userPreferences.maxCostPerTask) {
      reasons.push(`Cost-effective solution ($${estimatedCost.toFixed(3)})`);
    }
    
    // Time reasoning
    const estimatedTime = this.estimateTime(strategy, classification);
    if (estimatedTime < factors.userPreferences.maxExecutionTime) {
      reasons.push(`Fast execution (${estimatedTime}ms)`);
    }
    
    return reasons.join('; ');
  }

  private estimateCost(strategy: RoutingStrategy, classification: TaskClassification): number {
    const costPerToken = {
      [RoutingStrategy.SONNET4_DIRECT]: 0.000015, // Sonnet 4 pricing
      [RoutingStrategy.MCP_TECHNICAL]: 0.000010,
      [RoutingStrategy.MCP_PROTOTYPING]: 0.000008,
      [RoutingStrategy.MCP_RESEARCH]: 0.000012,
      [RoutingStrategy.MCP_MULTILANG]: 0.000009,
      [RoutingStrategy.MCP_EFFICIENCY]: 0.000007
    };
    
    return classification.estimatedTokens * (costPerToken[strategy] || 0.000010);
  }

  private estimateTime(strategy: RoutingStrategy, classification: TaskClassification): number {
    const baseTime = {
      [RoutingStrategy.SONNET4_DIRECT]: 2000,
      [RoutingStrategy.MCP_TECHNICAL]: 1500,
      [RoutingStrategy.MCP_PROTOTYPING]: 1000,
      [RoutingStrategy.MCP_RESEARCH]: 1800,
      [RoutingStrategy.MCP_MULTILANG]: 1200,
      [RoutingStrategy.MCP_EFFICIENCY]: 800
    };
    
    const complexityMultiplier = 1 + classification.complexity;
    return (baseTime[strategy] || 1500) * complexityMultiplier;
  }

  private determineFallbackStrategy(strategy: RoutingStrategy): RoutingStrategy {
    const fallbacks = {
      [RoutingStrategy.SONNET4_DIRECT]: RoutingStrategy.SONNET4_DIRECT, // No fallback for Sonnet 4
      [RoutingStrategy.MCP_TECHNICAL]: RoutingStrategy.SONNET4_DIRECT,
      [RoutingStrategy.MCP_PROTOTYPING]: RoutingStrategy.SONNET4_DIRECT,
      [RoutingStrategy.MCP_RESEARCH]: RoutingStrategy.SONNET4_DIRECT,
      [RoutingStrategy.MCP_MULTILANG]: RoutingStrategy.SONNET4_DIRECT,
      [RoutingStrategy.MCP_EFFICIENCY]: RoutingStrategy.SONNET4_DIRECT
    };
    
    return fallbacks[strategy];
  }

  private getModelForStrategy(strategy: RoutingStrategy): string {
    const models = {
      [RoutingStrategy.SONNET4_DIRECT]: 'claude-sonnet-4',
      [RoutingStrategy.MCP_TECHNICAL]: 'qwen3-coder-480b-a35b',
      [RoutingStrategy.MCP_PROTOTYPING]: 'openai/gpt-oss-120b',
      [RoutingStrategy.MCP_RESEARCH]: 'google/gemini-2.5-pro',
      [RoutingStrategy.MCP_MULTILANG]: 'qwen2.5-coder-32b',
      [RoutingStrategy.MCP_EFFICIENCY]: 'agentica/deepcoder-14b'
    };
    
    return models[strategy];
  }

  private async checkModelAvailability(): Promise<Record<string, boolean>> {
    // This would check actual model availability
    // For now, return mock data
    return {
      'claude-sonnet-4': true,
      'qwen3-coder-480b-a35b': true,
      'openai/gpt-oss-120b': true,
      'google/gemini-2.5-pro': true,
      'qwen2.5-coder-32b': true,
      'agentica/deepcoder-14b': true
    };
  }

  private getHistoricalPerformance(): Record<RoutingStrategy, number> {
    // This would use actual historical data
    // For now, return default scores
    return {
      [RoutingStrategy.SONNET4_DIRECT]: 0.9,
      [RoutingStrategy.MCP_TECHNICAL]: 0.8,
      [RoutingStrategy.MCP_PROTOTYPING]: 0.7,
      [RoutingStrategy.MCP_RESEARCH]: 0.8,
      [RoutingStrategy.MCP_MULTILANG]: 0.7,
      [RoutingStrategy.MCP_EFFICIENCY]: 0.7
    };
  }

  private async estimateContextSize(context: ProjectContext): Promise<number> {
    // Estimate context size based on project complexity
    let size = 1000; // Base context
    
    size += context.dependencies.length * 50;
    size += context.projectType === 'mixed' ? 500 : 0;
    
    return size;
  }

  private estimateTokenBudget(): number {
    // This would calculate available token budget
    // For now, return a default value
    return 50000;
  }

  updateUserPreferences(preferences: Partial<UserPreferences>): void {
    this.userPreferences = { ...this.userPreferences, ...preferences };
  }

  getUserPreferences(): UserPreferences {
    return { ...this.userPreferences };
  }

  recordPerformance(strategy: RoutingStrategy, success: boolean, executionTime: number): void {
    if (!this.historicalData.has(strategy)) {
      this.historicalData.set(strategy, []);
    }
    
    const scores = this.historicalData.get(strategy)!;
    const score = success ? 1.0 : 0.0;
    scores.push(score);
    
    // Keep only last 100 records
    if (scores.length > 100) {
      scores.shift();
    }
  }

  getHistoricalData(): Map<RoutingStrategy, number[]> {
    return new Map(this.historicalData);
  }
}
