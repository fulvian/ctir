import { CTIRTask, TaskCategory } from "@/models/task";
import { CTIRSession } from "@/models/session";
import { RoutingDecision } from "@/models/routing";

export class SimpleRoutingEngine {
  decide(task: CTIRTask, session: CTIRSession): RoutingDecision {
    const complexity = task.complexity?.totalScore ?? 0.5;
    const estimatedTokens = (task as any).estimatedTokens ?? 0;

    // Routing specializzato OpenRouter per categoria (quando compito non enorme)
    if (estimatedTokens < 800 && complexity < 0.75) {
      switch (task.category) {
        case TaskCategory.ARCHITECTURE_DESIGN:
        case TaskCategory.INTEGRATION_WORK:
          return {
            strategy: "openrouter_technical",
            confidence: 0.8,
            reasoning: "Categoria tecnica/architetturale → modello tecnico OpenRouter",
            estimatedTokens: 3000,
            contextStrategy: 'minimal'
          };
        case TaskCategory.DOCUMENTATION:
          return {
            strategy: "openrouter_multilang",
            confidence: 0.8,
            reasoning: "Documentazione/multilingue → modello multilang OpenRouter",
            estimatedTokens: 3000,
            contextStrategy: 'minimal'
          };
        case TaskCategory.PERFORMANCE_OPT:
          return {
            strategy: "openrouter_efficiency",
            confidence: 0.8,
            reasoning: "Ottimizzazione/efficienza → modello efficiency OpenRouter",
            estimatedTokens: 3000,
            contextStrategy: 'minimal'
          };
        case TaskCategory.SECURITY_AUDIT:
          return {
            strategy: "openrouter_research",
            confidence: 0.75,
            reasoning: "Analisi/ricerca → modello research OpenRouter",
            estimatedTokens: 3000,
            contextStrategy: 'minimal'
          };
        default:
          // Prototyping di default per task medi
          if (complexity < 0.6) {
            return {
              strategy: "openrouter_prototyping",
              confidence: 0.8,
              reasoning: "Task medio → prototyping OpenRouter",
              estimatedTokens: 3000,
              contextStrategy: 'minimal'
            };
          }
      }
    }

    // Task complessi → Claude Sonnet (quando disponibile)
    return {
      strategy: "claude_direct",
      confidence: 0.85,
      reasoning: "Task complesso → Claude Sonnet",
      estimatedTokens: 3000,
      contextStrategy: 'minimal'
    };
  }
}
