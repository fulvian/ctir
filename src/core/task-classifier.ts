// Task Classifier - Analisi e classificazione task per complessità e routing
import { ProjectContext } from './project-detector';

export interface TaskClassification {
  taskId: string;
  description: string;
  category: TaskCategory;
  complexity: number; // 0-1 scale
  estimatedTokens: number;
  riskLevel: RiskLevel;
  domainKnowledge: DomainKnowledge[];
  recommendedStrategy: RoutingStrategy;
  confidence: number; // 0-1 scale
  reasoning: string;
}

export enum TaskCategory {
  SIMPLE_DEBUG = 'simple_debug',
  CODE_FORMATTING = 'code_formatting',
  UNIT_TESTING = 'unit_testing',
  DOCUMENTATION = 'documentation',
  REFACTORING_MINOR = 'refactoring_minor',
  ARCHITECTURE_DESIGN = 'architecture_design',
  COMPLEX_DEBUGGING = 'complex_debugging',
  INTEGRATION_WORK = 'integration_work',
  PERFORMANCE_OPT = 'performance_opt',
  PROJECT_CREATION = 'project_creation',
  RESEARCH_ANALYSIS = 'research_analysis'
}

export enum RiskLevel {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical'
}

export enum DomainKnowledge {
  FRONTEND = 'frontend',
  BACKEND = 'backend',
  DATABASE = 'database',
  DEVOPS = 'devops',
  AI_ML = 'ai_ml',
  SECURITY = 'security',
  PERFORMANCE = 'performance',
  ARCHITECTURE = 'architecture',
  TESTING = 'testing',
  DOCUMENTATION = 'documentation'
}

export enum RoutingStrategy {
  SONNET4_DIRECT = 'sonnet4_direct',
  MCP_TECHNICAL = 'mcp_technical',
  MCP_PROTOTYPING = 'mcp_prototyping',
  MCP_RESEARCH = 'mcp_research',
  MCP_MULTILANG = 'mcp_multilang',
  MCP_EFFICIENCY = 'mcp_efficiency'
}

export class TaskClassifier {
  private logger = console; // TODO: Replace with proper logger

  async analyze(task: string, context: ProjectContext): Promise<TaskClassification> {
    this.logger.log(`🔍 Analyzing task: ${task.substring(0, 100)}...`);
    
    // 1. Extract task features
    const features = await this.extractFeatures(task, context);
    
    // 2. Classify category
    const category = this.classifyCategory(task, features);
    
    // 3. Calculate complexity
    const complexity = this.calculateComplexity(features, category);
    
    // 4. Estimate token usage
    const estimatedTokens = this.estimateTokenUsage(task, features, complexity);
    
    // 5. Assess risk level
    const riskLevel = this.assessRiskLevel(features, category, complexity);
    
    // 6. Identify domain knowledge
    const domainKnowledge = this.identifyDomainKnowledge(task, features);
    
    // 7. Determine routing strategy
    const { strategy, confidence, reasoning } = this.determineRoutingStrategy(
      category, complexity, riskLevel, domainKnowledge, estimatedTokens
    );
    
    const classification: TaskClassification = {
      taskId: this.generateTaskId(task),
      description: task,
      category,
      complexity,
      estimatedTokens,
      riskLevel,
      domainKnowledge,
      recommendedStrategy: strategy,
      confidence,
      reasoning
    };
    
    this.logger.log(`✅ Task classified: ${category} (complexity: ${complexity.toFixed(2)}, strategy: ${strategy})`);
    
    return classification;
  }

  private async extractFeatures(task: string, context: ProjectContext): Promise<TaskFeatures> {
    const keywords = this.extractKeywords(task);
    const fileReferences = this.extractFileReferences(task);
    const complexityIndicators = this.extractComplexityIndicators(task);
    const domainIndicators = this.extractDomainIndicators(task);
    
    return {
      keywords,
      fileReferences,
      complexityIndicators,
      domainIndicators,
      taskLength: task.length,
      hasCodeBlocks: task.includes('```'),
      hasErrorMessages: this.containsErrorMessages(task),
      hasArchitectureTerms: this.containsArchitectureTerms(task),
      projectType: context.projectType,
      dependencies: context.dependencies
    };
  }

  private classifyCategory(task: string, features: TaskFeatures): TaskCategory {
    const taskLower = task.toLowerCase();
    
    // Simple debug patterns
    if (this.matchesPatterns(taskLower, [
      'fix error', 'debug', 'bug', 'syntax error', 'compilation error',
      'fix this', 'what\'s wrong', 'why is this failing'
    ])) {
      return features.complexityIndicators.length > 2 
        ? TaskCategory.COMPLEX_DEBUGGING 
        : TaskCategory.SIMPLE_DEBUG;
    }
    
    // Code formatting patterns
    if (this.matchesPatterns(taskLower, [
      'format', 'lint', 'prettier', 'style', 'indentation',
      'clean up', 'organize code'
    ])) {
      return TaskCategory.CODE_FORMATTING;
    }
    
    // Unit testing patterns
    if (this.matchesPatterns(taskLower, [
      'test', 'unit test', 'write test', 'test case', 'coverage',
      'mock', 'stub', 'assert'
    ])) {
      return TaskCategory.UNIT_TESTING;
    }
    
    // Documentation patterns
    if (this.matchesPatterns(taskLower, [
      'document', 'readme', 'comment', 'explain', 'documentation',
      'api docs', 'user guide', 'tutorial'
    ])) {
      return TaskCategory.DOCUMENTATION;
    }
    
    // Architecture patterns
    if (this.matchesPatterns(taskLower, [
      'architecture', 'design', 'structure', 'framework', 'pattern',
      'create project', 'new project', 'setup', 'initialize'
    ])) {
      return TaskCategory.ARCHITECTURE_DESIGN;
    }
    
    // Refactoring patterns
    if (this.matchesPatterns(taskLower, [
      'refactor', 'restructure', 'reorganize', 'improve', 'optimize',
      'clean up code', 'simplify'
    ])) {
      return TaskCategory.REFACTORING_MINOR;
    }
    
    // Integration patterns
    if (this.matchesPatterns(taskLower, [
      'integrate', 'api', 'service', 'database', 'connection',
      'webhook', 'endpoint', 'middleware'
    ])) {
      return TaskCategory.INTEGRATION_WORK;
    }
    
    // Performance patterns
    if (this.matchesPatterns(taskLower, [
      'performance', 'optimize', 'speed', 'memory', 'efficiency',
      'bottleneck', 'profiling'
    ])) {
      return TaskCategory.PERFORMANCE_OPT;
    }
    
    // Research patterns
    if (this.matchesPatterns(taskLower, [
      'research', 'analyze', 'investigate', 'study', 'compare',
      'evaluate', 'benchmark'
    ])) {
      return TaskCategory.RESEARCH_ANALYSIS;
    }
    
    // Default to simple debug
    return TaskCategory.SIMPLE_DEBUG;
  }

  private calculateComplexity(features: TaskFeatures, category: TaskCategory): number {
    let complexity = 0;
    
    // Base complexity by category
    const categoryComplexity = {
      [TaskCategory.SIMPLE_DEBUG]: 0.2,
      [TaskCategory.CODE_FORMATTING]: 0.1,
      [TaskCategory.UNIT_TESTING]: 0.3,
      [TaskCategory.DOCUMENTATION]: 0.2,
      [TaskCategory.REFACTORING_MINOR]: 0.4,
      [TaskCategory.ARCHITECTURE_DESIGN]: 0.8,
      [TaskCategory.COMPLEX_DEBUGGING]: 0.6,
      [TaskCategory.INTEGRATION_WORK]: 0.5,
      [TaskCategory.PERFORMANCE_OPT]: 0.5,
      [TaskCategory.PROJECT_CREATION]: 0.7,
      [TaskCategory.RESEARCH_ANALYSIS]: 0.4
    };
    
    complexity += categoryComplexity[category] * 0.4;
    
    // File references increase complexity
    complexity += Math.min(features.fileReferences.length * 0.1, 0.3);
    
    // Complexity indicators
    complexity += Math.min(features.complexityIndicators.length * 0.05, 0.2);
    
    // Domain knowledge requirements
    complexity += Math.min(features.domainIndicators.length * 0.05, 0.2);
    
    // Task length factor
    if (features.taskLength > 1000) complexity += 0.1;
    if (features.taskLength > 2000) complexity += 0.1;
    
    // Code blocks indicate implementation complexity
    if (features.hasCodeBlocks) complexity += 0.1;
    
    // Architecture terms indicate high complexity
    if (features.hasArchitectureTerms) complexity += 0.2;
    
    return Math.min(complexity, 1.0);
  }

  private estimateTokenUsage(task: string, features: TaskFeatures, complexity: number): number {
    // Base token estimation
    let tokens = task.length * 0.75; // Rough estimation
    
    // Complexity multiplier
    tokens *= (1 + complexity);
    
    // File references add context
    tokens += features.fileReferences.length * 200;
    
    // Domain knowledge adds context
    tokens += features.domainIndicators.length * 150;
    
    // Code blocks add significant tokens
    if (features.hasCodeBlocks) tokens *= 1.5;
    
    return Math.round(tokens);
  }

  private assessRiskLevel(features: TaskFeatures, category: TaskCategory, complexity: number): RiskLevel {
    // High risk categories
    if ([TaskCategory.ARCHITECTURE_DESIGN, TaskCategory.PROJECT_CREATION].includes(category)) {
      return RiskLevel.CRITICAL;
    }
    
    // Medium-high risk categories
    if ([TaskCategory.COMPLEX_DEBUGGING, TaskCategory.INTEGRATION_WORK].includes(category)) {
      return RiskLevel.HIGH;
    }
    
    // Medium risk categories
    if ([TaskCategory.REFACTORING_MINOR, TaskCategory.PERFORMANCE_OPT].includes(category)) {
      return RiskLevel.MEDIUM;
    }
    
    // Low risk categories
    if ([TaskCategory.SIMPLE_DEBUG, TaskCategory.CODE_FORMATTING, TaskCategory.DOCUMENTATION].includes(category)) {
      return RiskLevel.LOW;
    }
    
    // Complexity-based risk assessment
    if (complexity > 0.7) return RiskLevel.HIGH;
    if (complexity > 0.4) return RiskLevel.MEDIUM;
    return RiskLevel.LOW;
  }

  private identifyDomainKnowledge(task: string, features: TaskFeatures): DomainKnowledge[] {
    const taskLower = task.toLowerCase();
    const domains: DomainKnowledge[] = [];
    
    // Frontend
    if (this.matchesPatterns(taskLower, ['react', 'vue', 'angular', 'frontend', 'ui', 'component', 'css', 'html'])) {
      domains.push(DomainKnowledge.FRONTEND);
    }
    
    // Backend
    if (this.matchesPatterns(taskLower, ['api', 'server', 'backend', 'endpoint', 'controller', 'service'])) {
      domains.push(DomainKnowledge.BACKEND);
    }
    
    // Database
    if (this.matchesPatterns(taskLower, ['database', 'sql', 'query', 'table', 'migration', 'orm'])) {
      domains.push(DomainKnowledge.DATABASE);
    }
    
    // DevOps
    if (this.matchesPatterns(taskLower, ['deploy', 'docker', 'kubernetes', 'ci/cd', 'pipeline', 'infrastructure'])) {
      domains.push(DomainKnowledge.DEVOPS);
    }
    
    // AI/ML
    if (this.matchesPatterns(taskLower, ['ai', 'ml', 'machine learning', 'neural', 'model', 'training'])) {
      domains.push(DomainKnowledge.AI_ML);
    }
    
    // Security
    if (this.matchesPatterns(taskLower, ['security', 'auth', 'authentication', 'authorization', 'encrypt', 'secure'])) {
      domains.push(DomainKnowledge.SECURITY);
    }
    
    // Performance
    if (this.matchesPatterns(taskLower, ['performance', 'optimize', 'speed', 'memory', 'efficiency'])) {
      domains.push(DomainKnowledge.PERFORMANCE);
    }
    
    // Architecture
    if (this.matchesPatterns(taskLower, ['architecture', 'design', 'pattern', 'structure', 'framework'])) {
      domains.push(DomainKnowledge.ARCHITECTURE);
    }
    
    // Testing
    if (this.matchesPatterns(taskLower, ['test', 'testing', 'coverage', 'mock', 'stub', 'assert'])) {
      domains.push(DomainKnowledge.TESTING);
    }
    
    return domains;
  }

  private determineRoutingStrategy(
    category: TaskCategory,
    complexity: number,
    riskLevel: RiskLevel,
    domainKnowledge: DomainKnowledge[],
    estimatedTokens: number
  ): { strategy: RoutingStrategy; confidence: number; reasoning: string } {
    
    // Critical tasks always go to Sonnet 4
    if (riskLevel === RiskLevel.CRITICAL || complexity > 0.7) {
      return {
        strategy: RoutingStrategy.SONNET4_DIRECT,
        confidence: 0.9,
        reasoning: 'Critical task requiring Sonnet 4 expertise'
      };
    }
    
    // High token usage goes to Sonnet 4
    if (estimatedTokens > 8000) {
      return {
        strategy: RoutingStrategy.SONNET4_DIRECT,
        confidence: 0.8,
        reasoning: 'High token usage requires Sonnet 4 context window'
      };
    }
    
    // Architecture and project creation
    if (category === TaskCategory.ARCHITECTURE_DESIGN || category === TaskCategory.PROJECT_CREATION) {
      return {
        strategy: RoutingStrategy.MCP_TECHNICAL,
        confidence: 0.8,
        reasoning: 'Architecture task delegated to Technical Lead agent'
      };
    }
    
    // Research and analysis
    if (category === TaskCategory.RESEARCH_ANALYSIS) {
      return {
        strategy: RoutingStrategy.MCP_RESEARCH,
        confidence: 0.8,
        reasoning: 'Research task delegated to Research agent'
      };
    }
    
    // Performance optimization
    if (category === TaskCategory.PERFORMANCE_OPT) {
      return {
        strategy: RoutingStrategy.MCP_EFFICIENCY,
        confidence: 0.8,
        reasoning: 'Performance task delegated to Efficiency agent'
      };
    }
    
    // Multi-language tasks
    if (domainKnowledge.length > 2) {
      return {
        strategy: RoutingStrategy.MCP_MULTILANG,
        confidence: 0.7,
        reasoning: 'Multi-domain task delegated to Multi-Language agent'
      };
    }
    
    // Simple tasks for prototyping
    if (complexity < 0.3 && riskLevel === RiskLevel.LOW) {
      return {
        strategy: RoutingStrategy.MCP_PROTOTYPING,
        confidence: 0.7,
        reasoning: 'Simple task delegated to Prototyping agent'
      };
    }
    
    // Default to Sonnet 4 for medium complexity
    return {
      strategy: RoutingStrategy.SONNET4_DIRECT,
      confidence: 0.6,
      reasoning: 'Medium complexity task handled by Sonnet 4'
    };
  }

  private extractKeywords(task: string): string[] {
    const words = task.toLowerCase().split(/\s+/);
    const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can', 'this', 'that', 'these', 'those']);
    
    return words.filter(word => 
      word.length > 2 && 
      !stopWords.has(word) && 
      /^[a-zA-Z]+$/.test(word)
    );
  }

  private extractFileReferences(task: string): string[] {
    const filePattern = /[\w\-\.\/]+\.(js|ts|py|java|cpp|c|h|html|css|json|yaml|yml|md|txt|sql|sh|bat|ps1)/gi;
    return task.match(filePattern) || [];
  }

  private extractComplexityIndicators(task: string): string[] {
    const complexityWords = [
      'complex', 'complicated', 'difficult', 'challenging', 'advanced',
      'multiple', 'several', 'various', 'different', 'complexity',
      'architecture', 'framework', 'pattern', 'design', 'structure'
    ];
    
    const taskLower = task.toLowerCase();
    return complexityWords.filter(word => taskLower.includes(word));
  }

  private extractDomainIndicators(task: string): string[] {
    const domainWords = [
      'frontend', 'backend', 'database', 'api', 'service', 'component',
      'react', 'vue', 'angular', 'node', 'python', 'java', 'sql',
      'docker', 'kubernetes', 'deploy', 'test', 'testing', 'security'
    ];
    
    const taskLower = task.toLowerCase();
    return domainWords.filter(word => taskLower.includes(word));
  }

  private containsErrorMessages(task: string): boolean {
    const errorPatterns = [
      /error:/i, /exception:/i, /failed/i, /failed to/i,
      /cannot/i, /unable to/i, /undefined/i, /null/i,
      /syntax error/i, /compilation error/i, /runtime error/i
    ];
    
    return errorPatterns.some(pattern => pattern.test(task));
  }

  private containsArchitectureTerms(task: string): boolean {
    const architectureTerms = [
      'architecture', 'design pattern', 'framework', 'structure',
      'microservice', 'monolith', 'distributed', 'scalable',
      'maintainable', 'extensible', 'modular'
    ];
    
    const taskLower = task.toLowerCase();
    return architectureTerms.some(term => taskLower.includes(term));
  }

  private matchesPatterns(text: string, patterns: string[]): boolean {
    return patterns.some(pattern => text.includes(pattern));
  }

  private generateTaskId(task: string): string {
    const timestamp = Date.now().toString(36);
    const hash = task.substring(0, 10).replace(/\s+/g, '-').toLowerCase();
    return `task-${hash}-${timestamp}`;
  }
}

interface TaskFeatures {
  keywords: string[];
  fileReferences: string[];
  complexityIndicators: string[];
  domainIndicators: string[];
  taskLength: number;
  hasCodeBlocks: boolean;
  hasErrorMessages: boolean;
  hasArchitectureTerms: boolean;
  projectType: string;
  dependencies: string[];
}
