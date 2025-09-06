// Agent Profiles - Configurazione modelli specializzati
export interface AgentProfile {
  id: string;
  name: string;
  model: string;
  description: string;
  specialties: string[];
  temperature: number;
  maxTokens: number;
  costPerToken: number;
  averageResponseTime: number;
  contextLength: number;
  capabilities: AgentCapability[];
  useCases: string[];
  limitations: string[];
}

export interface AgentCapability {
  name: string;
  description: string;
  proficiency: number; // 0-1 scale
}

export interface AgentPerformance {
  agentId: string;
  totalTasks: number;
  successfulTasks: number;
  averageExecutionTime: number;
  averageTokensUsed: number;
  successRate: number;
  lastUsed: Date;
}

export class AgentProfiles {
  private profiles: Map<string, AgentProfile> = new Map();
  private performance: Map<string, AgentPerformance> = new Map();
  private logger = console; // TODO: Replace with proper logger

  constructor() {
    this.initializeProfiles();
  }

  private initializeProfiles(): void {
    // Technical Lead & Architecture Agent
    this.profiles.set('technical', {
      id: 'technical',
      name: 'Technical Lead',
      model: 'qwen3-coder-480b-a35b',
      description: 'Expert in architecture design, technical leadership, and complex system design',
      specialties: ['architecture', 'system design', 'technical leadership', 'code review', 'best practices'],
      temperature: 0.3,
      maxTokens: 4000,
      costPerToken: 0.000010,
      averageResponseTime: 1500,
      contextLength: 128000,
      capabilities: [
        { name: 'Architecture Design', description: 'Design scalable system architectures', proficiency: 0.95 },
        { name: 'Code Review', description: 'Comprehensive code review and best practices', proficiency: 0.90 },
        { name: 'Technical Leadership', description: 'Guide technical decisions and strategy', proficiency: 0.85 },
        { name: 'System Design', description: 'Design complex distributed systems', proficiency: 0.90 },
        { name: 'Documentation', description: 'Create technical documentation', proficiency: 0.80 }
      ],
      useCases: [
        'Designing microservices architecture',
        'Creating technical specifications',
        'Code review and refactoring',
        'System integration planning',
        'Technical debt assessment'
      ],
      limitations: [
        'May be slower for simple tasks',
        'Higher cost per token',
        'Requires clear requirements'
      ]
    });

    // Rapid Prototyping Specialist
    this.profiles.set('prototyping', {
      id: 'prototyping',
      name: 'Prototyping Specialist',
      model: 'openai/gpt-oss-120b',
      description: 'Fast-paced development and rapid prototyping expert',
      specialties: ['rapid prototyping', 'quick solutions', 'MVP development', 'iterative development'],
      temperature: 0.7,
      maxTokens: 2000,
      costPerToken: 0.000008,
      averageResponseTime: 1000,
      contextLength: 128000,
      capabilities: [
        { name: 'Rapid Prototyping', description: 'Quick implementation of ideas', proficiency: 0.95 },
        { name: 'MVP Development', description: 'Minimum viable product creation', proficiency: 0.90 },
        { name: 'Quick Solutions', description: 'Fast problem solving', proficiency: 0.85 },
        { name: 'Iterative Development', description: 'Incremental improvement cycles', proficiency: 0.80 },
        { name: 'Creative Solutions', description: 'Innovative approaches to problems', proficiency: 0.75 }
      ],
      useCases: [
        'Creating proof of concepts',
        'Rapid feature development',
        'Exploratory coding',
        'Quick bug fixes',
        'MVP development'
      ],
      limitations: [
        'May not follow best practices',
        'Limited error handling',
        'Not suitable for production code'
      ]
    });

    // Research & Problem Solving Agent
    this.profiles.set('research', {
      id: 'research',
      name: 'Research Specialist',
      model: 'google/gemini-2.5-pro',
      description: 'Deep research and complex problem solving expert',
      specialties: ['research', 'analysis', 'problem solving', 'investigation', 'benchmarking'],
      temperature: 0.4,
      maxTokens: 3000,
      costPerToken: 0.000012,
      averageResponseTime: 1800,
      contextLength: 2000000,
      capabilities: [
        { name: 'Research Analysis', description: 'Comprehensive research and analysis', proficiency: 0.95 },
        { name: 'Problem Solving', description: 'Complex problem decomposition', proficiency: 0.90 },
        { name: 'Investigation', description: 'Deep investigation of issues', proficiency: 0.85 },
        { name: 'Benchmarking', description: 'Performance and feature comparison', proficiency: 0.80 },
        { name: 'Documentation', description: 'Research documentation and reports', proficiency: 0.85 }
      ],
      useCases: [
        'Technology research and comparison',
        'Performance analysis',
        'Problem investigation',
        'Best practices research',
        'Competitive analysis'
      ],
      limitations: [
        'Slower response time',
        'Higher cost per token',
        'May over-analyze simple problems'
      ]
    });

    // Multi-Language Developer
    this.profiles.set('multilang', {
      id: 'multilang',
      name: 'Multi-Language Developer',
      model: 'qwen2.5-coder-32b',
      description: 'Expert in multiple programming languages and cross-platform development',
      specialties: ['multi-language', 'cross-platform', 'legacy code', 'language migration', 'polyglot'],
      temperature: 0.5,
      maxTokens: 2500,
      costPerToken: 0.000009,
      averageResponseTime: 1200,
      contextLength: 128000,
      capabilities: [
        { name: 'Multi-Language', description: 'Expertise in multiple programming languages', proficiency: 0.90 },
        { name: 'Cross-Platform', description: 'Cross-platform development', proficiency: 0.85 },
        { name: 'Legacy Code', description: 'Working with legacy systems', proficiency: 0.80 },
        { name: 'Language Migration', description: 'Migrating between languages', proficiency: 0.75 },
        { name: 'Polyglot Development', description: 'Multi-language project management', proficiency: 0.85 }
      ],
      useCases: [
        'Cross-platform development',
        'Language migration projects',
        'Legacy code maintenance',
        'Multi-language integrations',
        'Polyglot project management'
      ],
      limitations: [
        'May not be expert in any single language',
        'Limited deep language-specific knowledge',
        'May suggest generic solutions'
      ]
    });

    // Efficiency Champion
    this.profiles.set('efficiency', {
      id: 'efficiency',
      name: 'Efficiency Champion',
      model: 'agentica/deepcoder-14b',
      description: 'Performance optimization and efficiency expert',
      specialties: ['performance', 'optimization', 'efficiency', 'resource management', 'scalability'],
      temperature: 0.2,
      maxTokens: 1500,
      costPerToken: 0.000007,
      averageResponseTime: 800,
      contextLength: 128000,
      capabilities: [
        { name: 'Performance Optimization', description: 'Code and system optimization', proficiency: 0.95 },
        { name: 'Efficiency Analysis', description: 'Resource usage analysis', proficiency: 0.90 },
        { name: 'Scalability', description: 'Scalable system design', proficiency: 0.85 },
        { name: 'Resource Management', description: 'Memory and CPU optimization', proficiency: 0.80 },
        { name: 'Algorithm Optimization', description: 'Algorithmic improvements', proficiency: 0.85 }
      ],
      useCases: [
        'Performance optimization',
        'Resource usage analysis',
        'Scalability improvements',
        'Algorithm optimization',
        'System efficiency tuning'
      ],
      limitations: [
        'May sacrifice readability for performance',
        'Limited creative solutions',
        'May over-optimize simple code'
      ]
    });
  }

  getProfile(agentId: string): AgentProfile | undefined {
    return this.profiles.get(agentId);
  }

  getAllProfiles(): Map<string, AgentProfile> {
    return new Map(this.profiles);
  }

  getProfilesBySpecialty(specialty: string): AgentProfile[] {
    return Array.from(this.profiles.values()).filter(profile =>
      profile.specialties.some(s => s.toLowerCase().includes(specialty.toLowerCase()))
    );
  }

  getBestProfileForTask(
    taskCategory: string,
    complexity: number,
    domainKnowledge: string[]
  ): AgentProfile | undefined {
    
    // Score each profile based on task requirements
    let bestProfile: AgentProfile | undefined;
    let bestScore = 0;
    
    for (const profile of this.profiles.values()) {
      let score = 0;
      
      // Match specialties
      const specialtyMatches = profile.specialties.filter(specialty =>
        domainKnowledge.some(domain => 
          specialty.toLowerCase().includes(domain.toLowerCase()) ||
          domain.toLowerCase().includes(specialty.toLowerCase())
        )
      ).length;
      
      score += specialtyMatches * 0.3;
      
      // Complexity match
      if (complexity > 0.7 && profile.id === 'technical') {
        score += 0.3;
      } else if (complexity < 0.3 && profile.id === 'prototyping') {
        score += 0.3;
      } else if (complexity > 0.5 && profile.id === 'research') {
        score += 0.2;
      }
      
      // Task category match
      if (taskCategory.includes('architecture') && profile.id === 'technical') {
        score += 0.2;
      } else if (taskCategory.includes('prototype') && profile.id === 'prototyping') {
        score += 0.2;
      } else if (taskCategory.includes('research') && profile.id === 'research') {
        score += 0.2;
      } else if (taskCategory.includes('performance') && profile.id === 'efficiency') {
        score += 0.2;
      }
      
      if (score > bestScore) {
        bestScore = score;
        bestProfile = profile;
      }
    }
    
    return bestProfile;
  }

  updatePerformance(agentId: string, success: boolean, executionTime: number, tokensUsed: number): void {
    if (!this.performance.has(agentId)) {
      this.performance.set(agentId, {
        agentId,
        totalTasks: 0,
        successfulTasks: 0,
        averageExecutionTime: 0,
        averageTokensUsed: 0,
        successRate: 0,
        lastUsed: new Date()
      });
    }
    
    const perf = this.performance.get(agentId)!;
    perf.totalTasks++;
    if (success) perf.successfulTasks++;
    perf.averageExecutionTime = (perf.averageExecutionTime * (perf.totalTasks - 1) + executionTime) / perf.totalTasks;
    perf.averageTokensUsed = (perf.averageTokensUsed * (perf.totalTasks - 1) + tokensUsed) / perf.totalTasks;
    perf.successRate = perf.successfulTasks / perf.totalTasks;
    perf.lastUsed = new Date();
  }

  getPerformance(agentId: string): AgentPerformance | undefined {
    return this.performance.get(agentId);
  }

  getAllPerformance(): Map<string, AgentPerformance> {
    return new Map(this.performance);
  }

  getTopPerformers(limit: number = 5): AgentPerformance[] {
    return Array.from(this.performance.values())
      .sort((a, b) => b.successRate - a.successRate)
      .slice(0, limit);
  }

  getAgentRecommendations(
    taskDescription: string,
    complexity: number,
    domainKnowledge: string[]
  ): Array<{ profile: AgentProfile; score: number; reasoning: string }> {
    
    const recommendations: Array<{ profile: AgentProfile; score: number; reasoning: string }> = [];
    
    for (const profile of this.profiles.values()) {
      let score = 0;
      const reasons: string[] = [];
      
      // Specialty matching
      const specialtyMatches = profile.specialties.filter(specialty =>
        domainKnowledge.some(domain => 
          specialty.toLowerCase().includes(domain.toLowerCase()) ||
          domain.toLowerCase().includes(specialty.toLowerCase())
        )
      );
      
      if (specialtyMatches.length > 0) {
        score += specialtyMatches.length * 0.2;
        reasons.push(`Matches specialties: ${specialtyMatches.join(', ')}`);
      }
      
      // Complexity matching
      if (complexity > 0.7 && profile.id === 'technical') {
        score += 0.3;
        reasons.push('High complexity requires technical expertise');
      } else if (complexity < 0.3 && profile.id === 'prototyping') {
        score += 0.3;
        reasons.push('Low complexity suitable for rapid prototyping');
      } else if (complexity > 0.5 && profile.id === 'research') {
        score += 0.2;
        reasons.push('Medium complexity benefits from research analysis');
      }
      
      // Task description matching
      const taskLower = taskDescription.toLowerCase();
      if (taskLower.includes('architecture') && profile.id === 'technical') {
        score += 0.2;
        reasons.push('Architecture task matches technical expertise');
      } else if (taskLower.includes('prototype') && profile.id === 'prototyping') {
        score += 0.2;
        reasons.push('Prototyping task matches rapid development expertise');
      } else if (taskLower.includes('research') && profile.id === 'research') {
        score += 0.2;
        reasons.push('Research task matches analytical expertise');
      } else if (taskLower.includes('performance') && profile.id === 'efficiency') {
        score += 0.2;
        reasons.push('Performance task matches optimization expertise');
      }
      
      // Performance factor
      const perf = this.performance.get(profile.id);
      if (perf && perf.successRate > 0.8) {
        score += 0.1;
        reasons.push(`High success rate: ${(perf.successRate * 100).toFixed(1)}%`);
      }
      
      if (score > 0) {
        recommendations.push({
          profile,
          score,
          reasoning: reasons.join('; ')
        });
      }
    }
    
    return recommendations.sort((a, b) => b.score - a.score);
  }

  resetPerformance(): void {
    this.performance.clear();
  }

  exportProfiles(): string {
    return JSON.stringify({
      profiles: Array.from(this.profiles.entries()),
      performance: Array.from(this.performance.entries())
    }, null, 2);
  }

  importProfiles(data: string): void {
    try {
      const parsed = JSON.parse(data);
      
      if (parsed.profiles) {
        this.profiles = new Map(parsed.profiles);
      }
      
      if (parsed.performance) {
        this.performance = new Map(parsed.performance);
      }
      
      this.logger.log('✅ Agent profiles imported successfully');
    } catch (error) {
      this.logger.error(`❌ Failed to import profiles: ${error}`);
      throw error;
    }
  }
}
