/**
 * Claude Code Limits Manager
 * 
 * Gestione completa dei limiti di utilizzo Claude Code per piano Pro
 * Basato sulle specifiche ufficiali Anthropic (aggiornato Agosto 2025)
 */

export interface ClaudeCodeLimits {
  // Limiti di sessione (5 ore)
  sessionLimits: {
    maxPrompts: number; // 10-40 prompt per sessione
    maxTokens: number; // 200.000 token per sessione
    resetIntervalHours: number; // 5 ore
  };
  
  // Limiti settimanali (introdotti Agosto 2025)
  weeklyLimits: {
    maxHoursSonnet4: number; // 40-80 ore per settimana
    resetIntervalDays: number; // 7 giorni
    appliesToPercentage: number; // <5% degli abbonati
  };
  
  // Limiti tecnici
  technicalLimits: {
    idealRepositorySize: number; // <1.000 righe
    contextWindow: number; // 200.000 token
    maxWords: number; // ~150.000 parole
  };
  
  // Configurazione piano
  planConfig: {
    planType: 'pro' | 'max' | 'max-plus';
    hasOpusAccess: boolean; // Solo web, non in Claude Code
    sonnet4Only: boolean; // Solo Sonnet 4 in Claude Code
  };
}

export interface UsageMetrics {
  sessionUsage: {
    promptsUsed: number;
    tokensUsed: number;
    sessionStartTime: Date;
    sessionEndTime?: Date;
    resetTime: Date;
  };
  
  weeklyUsage: {
    hoursUsed: number;
    weekStartDate: Date;
    weekEndDate: Date;
    resetDate: Date;
  };
  
  projectMetrics: {
    repositorySize: number;
    complexityScore: number;
    estimatedTokenConsumption: number;
  };
}

export interface LimitStatus {
  sessionStatus: {
    remainingPrompts: number;
    remainingTokens: number;
    timeUntilReset: number; // minuti
    isNearLimit: boolean;
    isAtLimit: boolean;
  };
  
  weeklyStatus: {
    remainingHours: number;
    daysUntilReset: number;
    isNearLimit: boolean;
    isAtLimit: boolean;
  };
  
  recommendations: string[];
}

export class ClaudeCodeLimitsManager {
  private limits: ClaudeCodeLimits;
  private currentUsage: UsageMetrics;
  private logger = console;

  constructor(planType: 'pro' | 'max' | 'max-plus' = 'pro') {
    this.limits = this.initializeLimits(planType);
    this.currentUsage = this.initializeUsage();
  }

  private initializeLimits(planType: 'pro' | 'max' | 'max-plus'): ClaudeCodeLimits {
    const baseLimits = {
      sessionLimits: {
        maxPrompts: 25, // Media tra 10-40
        maxTokens: 200000,
        resetIntervalHours: 5
      },
      weeklyLimits: {
        maxHoursSonnet4: 60, // Media tra 40-80
        resetIntervalDays: 7,
        appliesToPercentage: 5
      },
      technicalLimits: {
        idealRepositorySize: 1000,
        contextWindow: 200000,
        maxWords: 150000
      },
      planConfig: {
        planType,
        hasOpusAccess: planType !== 'pro',
        sonnet4Only: planType === 'pro'
      }
    };

    // Aggiorna limiti per piani superiori
    if (planType === 'max') {
      baseLimits.weeklyLimits.maxHoursSonnet4 = 210; // 140-280 ore
      baseLimits.sessionLimits.maxPrompts = 125; // 5x Pro
    } else if (planType === 'max-plus') {
      baseLimits.weeklyLimits.maxHoursSonnet4 = 360; // 240-480 ore
      baseLimits.sessionLimits.maxPrompts = 500; // 20x Pro
    }

    return baseLimits;
  }

  private initializeUsage(): UsageMetrics {
    return {
      sessionUsage: {
        promptsUsed: 0,
        tokensUsed: 0,
        sessionStartTime: new Date(),
        resetTime: this.calculateNextResetTime()
      },
      weeklyUsage: {
        hoursUsed: 0,
        weekStartDate: this.getWeekStart(),
        weekEndDate: this.getWeekEnd(),
        resetDate: this.getNextWeekReset()
      },
      projectMetrics: {
        repositorySize: 0,
        complexityScore: 0,
        estimatedTokenConsumption: 0
      }
    };
  }

  /**
   * Calcola il prossimo reset della sessione (ogni 5 ore)
   */
  private calculateNextResetTime(): Date {
    const now = new Date();
    const hoursSinceMidnight = now.getHours();
    const nextResetHour = Math.ceil(hoursSinceMidnight / 5) * 5;
    
    const resetTime = new Date(now);
    resetTime.setHours(nextResetHour, 0, 0, 0);
    
    // Se il prossimo reset è domani
    if (nextResetHour >= 24) {
      resetTime.setDate(resetTime.getDate() + 1);
      resetTime.setHours(0, 0, 0, 0);
    }
    
    return resetTime;
  }

  /**
   * Ottiene l'inizio della settimana corrente
   */
  private getWeekStart(): Date {
    const now = new Date();
    const dayOfWeek = now.getDay();
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - dayOfWeek);
    weekStart.setHours(0, 0, 0, 0);
    return weekStart;
  }

  /**
   * Ottiene la fine della settimana corrente
   */
  private getWeekEnd(): Date {
    const weekStart = this.getWeekStart();
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    weekEnd.setHours(23, 59, 59, 999);
    return weekEnd;
  }

  /**
   * Calcola il prossimo reset settimanale
   */
  private getNextWeekReset(): Date {
    const weekEnd = this.getWeekEnd();
    const nextReset = new Date(weekEnd);
    nextReset.setDate(weekEnd.getDate() + 1);
    nextReset.setHours(0, 0, 0, 0);
    return nextReset;
  }

  /**
   * Registra l'utilizzo di un prompt
   */
  recordPromptUsage(tokensUsed: number, complexity: number = 1): void {
    this.currentUsage.sessionUsage.promptsUsed += 1;
    this.currentUsage.sessionUsage.tokensUsed += tokensUsed;
    
    // Aggiorna metriche progetto
    this.currentUsage.projectMetrics.complexityScore = Math.max(
      this.currentUsage.projectMetrics.complexityScore,
      complexity
    );
    
    this.logger.log(`📊 Prompt registrato: ${tokensUsed} token, complessità: ${complexity}`);
  }

  /**
   * Registra l'utilizzo di ore settimanali
   */
  recordHourlyUsage(hoursUsed: number): void {
    this.currentUsage.weeklyUsage.hoursUsed += hoursUsed;
    this.logger.log(`⏰ Utilizzo settimanale aggiornato: ${hoursUsed} ore`);
  }

  /**
   * Aggiorna le metriche del progetto
   */
  updateProjectMetrics(repositorySize: number, estimatedTokens: number): void {
    this.currentUsage.projectMetrics.repositorySize = repositorySize;
    this.currentUsage.projectMetrics.estimatedTokenConsumption = estimatedTokens;
    
    // Calcola complessità basata sulla dimensione
    const complexityScore = Math.min(repositorySize / 1000, 10);
    this.currentUsage.projectMetrics.complexityScore = complexityScore;
  }

  /**
   * Ottiene lo stato attuale dei limiti
   */
  getLimitStatus(): LimitStatus {
    const sessionStatus = this.calculateSessionStatus();
    const weeklyStatus = this.calculateWeeklyStatus();
    const recommendations = this.generateRecommendations(sessionStatus, weeklyStatus);

    return {
      sessionStatus,
      weeklyStatus,
      recommendations
    };
  }

  private calculateSessionStatus() {
    const remainingPrompts = Math.max(0, this.limits.sessionLimits.maxPrompts - this.currentUsage.sessionUsage.promptsUsed);
    const remainingTokens = Math.max(0, this.limits.sessionLimits.maxTokens - this.currentUsage.sessionUsage.tokensUsed);
    const timeUntilReset = Math.max(0, (this.currentUsage.sessionUsage.resetTime.getTime() - Date.now()) / (1000 * 60));
    
    const isNearLimit = remainingPrompts <= 5 || remainingTokens <= 10000;
    const isAtLimit = remainingPrompts <= 0 || remainingTokens <= 0;

    return {
      remainingPrompts,
      remainingTokens,
      timeUntilReset: Math.round(timeUntilReset),
      isNearLimit,
      isAtLimit
    };
  }

  private calculateWeeklyStatus() {
    const remainingHours = Math.max(0, this.limits.weeklyLimits.maxHoursSonnet4 - this.currentUsage.weeklyUsage.hoursUsed);
    const daysUntilReset = Math.max(0, (this.currentUsage.weeklyUsage.resetDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    
    const isNearLimit = remainingHours <= 10;
    const isAtLimit = remainingHours <= 0;

    return {
      remainingHours,
      daysUntilReset: Math.round(daysUntilReset),
      isNearLimit,
      isAtLimit
    };
  }

  private generateRecommendations(sessionStatus: any, weeklyStatus: any): string[] {
    const recommendations: string[] = [];

    if (sessionStatus.isAtLimit) {
      recommendations.push("🚨 LIMITE SESSIONE RAGGIUNTO: Attendere il reset tra " + sessionStatus.timeUntilReset + " minuti");
    } else if (sessionStatus.isNearLimit) {
      recommendations.push("⚠️ LIMITE SESSIONE VICINO: " + sessionStatus.remainingPrompts + " prompt rimanenti");
    }

    if (weeklyStatus.isAtLimit) {
      recommendations.push("🚨 LIMITE SETTIMANALE RAGGIUNTO: Attendere il reset tra " + weeklyStatus.daysUntilReset + " giorni");
    } else if (weeklyStatus.isNearLimit) {
      recommendations.push("⚠️ LIMITE SETTIMANALE VICINO: " + weeklyStatus.remainingHours + " ore rimanenti");
    }

    // Raccomandazioni per ottimizzazione
    if (this.currentUsage.projectMetrics.repositorySize > this.limits.technicalLimits.idealRepositorySize) {
      recommendations.push("💡 CONSIGLIO: Progetto grande (" + this.currentUsage.projectMetrics.repositorySize + " righe). Considera di dividere in moduli più piccoli");
    }

    if (this.currentUsage.sessionUsage.tokensUsed > this.limits.sessionLimits.maxTokens * 0.8) {
      recommendations.push("💡 CONSIGLIO: Alto consumo token. Combina più domande in un singolo messaggio");
    }

    if (this.limits.planConfig.planType === 'pro' && weeklyStatus.remainingHours < 20) {
      recommendations.push("💡 CONSIGLIO: Considera l'upgrade al piano Max per più ore settimanali");
    }

    return recommendations;
  }

  /**
   * Verifica se è possibile eseguire un task
   */
  canExecuteTask(estimatedTokens: number, estimatedPrompts: number = 1): boolean {
    const status = this.getLimitStatus();
    
    return !status.sessionStatus.isAtLimit && 
           !status.weeklyStatus.isAtLimit &&
           status.sessionStatus.remainingTokens >= estimatedTokens &&
           status.sessionStatus.remainingPrompts >= estimatedPrompts;
  }

  /**
   * Ottiene il tempo ottimale per il prossimo reset
   */
  getOptimalResetTime(): Date {
    return this.currentUsage.sessionUsage.resetTime;
  }

  /**
   * Calcola l'efficienza di utilizzo
   */
  getEfficiencyScore(): number {
    const sessionEfficiency = this.currentUsage.sessionUsage.promptsUsed / this.limits.sessionLimits.maxPrompts;
    const weeklyEfficiency = this.currentUsage.weeklyUsage.hoursUsed / this.limits.weeklyLimits.maxHoursSonnet4;
    
    return Math.round((sessionEfficiency + weeklyEfficiency) / 2 * 100);
  }

  /**
   * Resetta i contatori di sessione (chiamato automaticamente al reset)
   */
  resetSession(): void {
    this.currentUsage.sessionUsage = {
      promptsUsed: 0,
      tokensUsed: 0,
      sessionStartTime: new Date(),
      resetTime: this.calculateNextResetTime()
    };
    
    this.logger.log("🔄 Sessione resettata - Contatori azzerati");
  }

  /**
   * Resetta i contatori settimanali (chiamato automaticamente al reset)
   */
  resetWeekly(): void {
    this.currentUsage.weeklyUsage = {
      hoursUsed: 0,
      weekStartDate: this.getWeekStart(),
      weekEndDate: this.getWeekEnd(),
      resetDate: this.getNextWeekReset()
    };
    
    this.logger.log("🔄 Contatori settimanali resettati");
  }

  /**
   * Ottiene un report completo dei limiti
   */
  getLimitsReport(): string {
    const status = this.getLimitStatus();
    const efficiency = this.getEfficiencyScore();
    
    return `
📊 REPORT LIMITI CLAUDE CODE - Piano ${this.limits.planConfig.planType.toUpperCase()}

🕐 LIMITI SESSIONE (Reset ogni 5 ore):
   • Prompt rimanenti: ${status.sessionStatus.remainingPrompts}/${this.limits.sessionLimits.maxPrompts}
   • Token rimanenti: ${status.sessionStatus.remainingTokens.toLocaleString()}/${this.limits.sessionLimits.maxTokens.toLocaleString()}
   • Reset tra: ${status.sessionStatus.timeUntilReset} minuti
   • Stato: ${status.sessionStatus.isAtLimit ? '🚨 LIMITE RAGGIUNTO' : status.sessionStatus.isNearLimit ? '⚠️ VICINO AL LIMITE' : '✅ OK'}

📅 LIMITI SETTIMANALI (Reset ogni 7 giorni):
   • Ore rimanenti: ${status.weeklyStatus.remainingHours}/${this.limits.weeklyLimits.maxHoursSonnet4}
   • Reset tra: ${status.weeklyStatus.daysUntilReset} giorni
   • Stato: ${status.weeklyStatus.isAtLimit ? '🚨 LIMITE RAGGIUNTO' : status.weeklyStatus.isNearLimit ? '⚠️ VICINO AL LIMITE' : '✅ OK'}

📈 METRICHE PROGETTO:
   • Dimensione repository: ${this.currentUsage.projectMetrics.repositorySize} righe
   • Complessità: ${this.currentUsage.projectMetrics.complexityScore.toFixed(1)}/10
   • Token stimati: ${this.currentUsage.projectMetrics.estimatedTokenConsumption.toLocaleString()}

⚡ EFFICIENZA: ${efficiency}%

💡 RACCOMANDAZIONI:
${status.recommendations.map(rec => `   • ${rec}`).join('\n')}
    `.trim();
  }
}
