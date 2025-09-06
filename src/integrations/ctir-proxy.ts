import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { TaskClassifier } from '@/core/classifier';
import { SimpleRoutingEngine } from '@/core/router-simple';
import { CTIRTask, TaskCategory } from '@/models/task';
import { CTIRSession } from '@/models/session';
import { logger } from '@/utils/logger';
import type { CTIRCore } from '@/core/engine';
import { ClaudeSessionMonitor, OpenRouterConfig } from '@/core/claude-session-monitor';
import { CCSessionsHooksManager } from '@/integrations/cc-sessions-hooks';

export class CTIRProxy {
  private app = express();
  private classifier = new TaskClassifier();
  private router = new SimpleRoutingEngine();
  private port = 3001;
  private ctirCore?: CTIRCore;
  private sessionMonitor?: ClaudeSessionMonitor;
  private transcriptDir = pathJoin(process.cwd(), '.claude', 'transcripts');
  private ccsHooks = new CCSessionsHooksManager(process.cwd());

  constructor() {
    this.setupMiddleware();
    this.setupRoutes();
  }

  // Delegation policy: decide when to prefer OpenRouter (even if Claude is available)
  private applyDelegationPolicy(task: CTIRTask, initialStrategy: string): { strategy: string; model?: string; reason?: string } {
    try {
      const enabled = String(process.env.CLAUDE_DELEGATION_ENABLED || 'true') === 'true';
      if (!enabled) return { strategy: initialStrategy };

      const reservePct = Math.min(Math.max(Number(process.env.CLAUDE_DELEGATION_RESERVE_PERCENT || '0.15'), 0), 0.9); // 0..0.9
      const minTokens = Math.max(Number(process.env.CLAUDE_DELEGATION_MIN_EST_TOKENS || '2000'), 0);
      const categories = String(process.env.CLAUDE_DELEGATION_ESCALATE_CATEGORIES || 'ARCHITECTURE_DESIGN,COMPLEX_DEBUGGING,INTEGRATION_WORK,PERFORMANCE_OPT,SECURITY_AUDIT')
        .split(',').map(s => s.trim()).filter(Boolean);

      const est = (task as any).estimatedTokens || 0;
      const cat = String(task.category || '');

      // Heuristic: if tokens are large OR category is high-risk, delegate to OpenRouter specialized
      const highRisk = categories.includes(cat);
      const large = est >= minTokens;

      if (highRisk || large) {
        // Map category to specialized strategy
        let strategy = 'openrouter_prototyping';
        if (cat === 'ARCHITECTURE_DESIGN' || cat === 'INTEGRATION_WORK') strategy = 'openrouter_technical';
        else if (cat === 'DOCUMENTATION') strategy = 'openrouter_multilang';
        else if (cat === 'PERFORMANCE_OPT') strategy = 'openrouter_efficiency';
        else if (cat === 'SECURITY_AUDIT') strategy = 'openrouter_research';

        return { strategy, reason: highRisk ? 'high_risk_category' : 'large_estimated_tokens' };
      }

      // Default: keep initial decision
      return { strategy: initialStrategy };
    } catch {
      return { strategy: initialStrategy };
    }
  }

  setCTIRCore(core: CTIRCore): void {
    this.ctirCore = core;
    
    // Inizializza il monitor della sessione Claude
    const openRouterConfig: OpenRouterConfig = {
      apiKey: process.env.OPEN_ROUTER_API_KEY || "",
      baseURL: "https://openrouter.ai/api/v1",
      models: {
        // Safe development defaults (free tiers); production can override via env/remote config
        default: process.env.OPENROUTER_DEFAULT_MODEL || "qwen/qwen-2.5-coder-32b-instruct:free",
        longContext: process.env.OPENROUTER_LONG_CONTEXT_MODEL || "qwen/qwen-2.5-coder-32b-instruct:free",
        background: process.env.OPENROUTER_BACKGROUND_MODEL || "qwen/qwen-2.5-coder-32b-instruct:free"
      }
    };
    
    this.sessionMonitor = new ClaudeSessionMonitor(
      openRouterConfig,
      process.env.CLAUDE_API_KEY
    );
    
    logger.info("CTIR Proxy: Session monitor initialized");
  }

  private setupMiddleware() {
    // Parse JSON bodies
    this.app.use(express.json({ limit: '50mb' }));
    // Ensure transcript directory exists
    try { fsMkdirSync(this.transcriptDir, { recursive: true }); } catch {}
    
    // Log all requests
    this.app.use((req, res, next) => {
      logger.info(`🌐 CTIR Proxy: ${req.method} ${req.path}`, {
        headers: req.headers,
        bodySize: req.body ? JSON.stringify(req.body).length : 0
      });
      next();
    });
  }

  private setupRoutes() {
    // Health check
    this.app.get('/health', (req, res) => {
      res.json({ 
        status: 'healthy', 
        service: 'CTIR Proxy',
        timestamp: new Date().toISOString()
      });
    });

    // Debug: OpenRouter key presence (masked) and remote health
    this.app.get('/debug/openrouter', async (req, res) => {
      try {
        const raw = (process.env.OPEN_ROUTER_API_KEY || '').trim();
        const masked = raw ? `${raw.slice(0,4)}…${raw.slice(-4)}` : '';
        // Try a light-weight models call to verify 401 vs ok
        let remote: any = { ok: false };
        if (raw) {
          try {
            const r = await fetch('https://openrouter.ai/api/v1/models', {
              method: 'GET',
              headers: {
                'Authorization': `Bearer ${raw}`,
                'HTTP-Referer': 'https://ctir.dev',
                'X-Title': 'CTIR Debug'
              }
            });
            remote.ok = r.ok;
            remote.status = r.status;
            remote.statusText = r.statusText;
          } catch (e) {
            remote.error = e instanceof Error ? e.message : String(e);
          }
        }
        res.json({ present: Boolean(raw), masked, remote });
      } catch (e) {
        res.status(500).json({ error: 'debug_failed' });
      }
    });

    // Model indicator endpoint
    this.app.get('/model-indicator', (req, res) => {
      try {
        if (!this.ctirCore) {
          return res.status(503).json({ 
            error: 'CTIR Core not initialized',
            indicator: '🎭 CTIR: Initializing...'
          });
        }

        const indicator = this.ctirCore.getFormattedModelIndicator();
        const data = this.ctirCore.getModelIndicator().getCurrentData();
        
        res.json({
          indicator,
          data,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        logger.error('Error getting model indicator', { error });
        res.status(500).json({ 
          error: 'Failed to get model indicator',
          indicator: '🎭 CTIR: Error'
        });
      }
    });

    // --- cc-sessions endpoints ---
    this.app.get('/cc-sessions/health', async (req, res) => {
      try {
        if (!this.ctirCore) return res.status(503).json({ ok: false, error: 'CTIR Core not initialized' });
        const ccs = this.ctirCore.getCCSessionsIntegration();
        const ok = await ccs.healthCheck();
        res.json({ ok });
      } catch (error) {
        logger.error('cc-sessions health error', { error });
        res.status(500).json({ ok: false, error: 'health_check_failed' });
      }
    });

    this.app.get('/cc-sessions/daic-mode', async (req, res) => {
      try {
        if (!this.ctirCore) return res.status(503).json({ error: 'CTIR Core not initialized' });
        const ccs = this.ctirCore.getCCSessionsIntegration();
        const mode = await ccs.getDAICMode();
        res.json({ mode });
      } catch (error) {
        logger.error('cc-sessions get daic error', { error });
        res.status(500).json({ error: 'get_daic_failed' });
      }
    });

    this.app.post('/cc-sessions/toggle-daic', async (req, res) => {
      try {
        if (!this.ctirCore) return res.status(503).json({ error: 'CTIR Core not initialized' });
        const ccs = this.ctirCore.getCCSessionsIntegration();
        const mode = await ccs.toggleDAICMode();
        res.json({ mode });
      } catch (error) {
        logger.error('cc-sessions toggle daic error', { error });
        res.status(500).json({ error: 'toggle_daic_failed' });
      }
    });

    this.app.post('/cc-sessions/set-task', async (req, res) => {
      try {
        if (!this.ctirCore) return res.status(503).json({ error: 'CTIR Core not initialized' });
        const { task, branch, services } = req.body || {};
        if (!task || !branch) return res.status(400).json({ error: 'task_and_branch_required' });
        const ccs = this.ctirCore.getCCSessionsIntegration();
        await ccs.setCurrentTask(task, branch, Array.isArray(services) ? services : []);
        res.json({ ok: true });
      } catch (error) {
        logger.error('cc-sessions set task error', { error });
        res.status(500).json({ ok: false, error: 'set_task_failed' });
      }
    });

    // Add trigger phrase
    this.app.post('/cc-sessions/add-trigger', async (req, res) => {
      try {
        const phrase = String(req.body?.phrase || '').trim();
        if (!phrase) return res.status(400).json({ error: 'phrase_required' });
        const configPath = pathJoin(process.cwd(), 'sessions', 'sessions-config.json');
        const data = JSON.parse(await fsPromises.readFile(configPath, 'utf-8'));
        const list = new Set<string>(Array.isArray(data.trigger_phrases) ? data.trigger_phrases : []);
        list.add(phrase);
        data.trigger_phrases = Array.from(list);
        await fsPromises.writeFile(configPath, JSON.stringify(data, null, 2));
        res.json({ ok: true, trigger_phrases: data.trigger_phrases });
      } catch (error) {
        logger.error('cc-sessions add-trigger error', { error });
        res.status(500).json({ error: 'add_trigger_failed' });
      }
    });

    // API mode get/set
    this.app.get('/cc-sessions/api-mode', async (req, res) => {
      try {
        const configPath = pathJoin(process.cwd(), 'sessions', 'sessions-config.json');
        const data = JSON.parse(await fsPromises.readFile(configPath, 'utf-8'));
        res.json({ api_mode: Boolean(data.api_mode) });
      } catch (error) {
        res.status(500).json({ error: 'read_failed' });
      }
    });
    this.app.post('/cc-sessions/api-mode', async (req, res) => {
      try {
        const enabled = Boolean(req.body?.enabled);
        const configPath = pathJoin(process.cwd(), 'sessions', 'sessions-config.json');
        const data = JSON.parse(await fsPromises.readFile(configPath, 'utf-8'));
        data.api_mode = enabled;
        await fsPromises.writeFile(configPath, JSON.stringify(data, null, 2));
        res.json({ ok: true, api_mode: enabled });
      } catch (error) {
        res.status(500).json({ error: 'write_failed' });
      }
    });

    // Create markdown task and set current
    this.app.post('/cc-sessions/create-task', async (req, res) => {
      try {
        if (!this.ctirCore) return res.status(503).json({ error: 'CTIR Core not initialized' });
        const { name, description, branch, services } = req.body || {};
        if (!name) return res.status(400).json({ error: 'name_required' });
        const ccs = this.ctirCore.getCCSessionsIntegration();
        const path = await ccs.createMarkdownTaskFile(name, description);
        // Enforce branch rule via setCurrentTask (does not auto-checkout)
        await ccs.setCurrentTask(name, branch || 'feature/' + name, Array.isArray(services) ? services : []);
        res.json({ ok: true, file: path });
      } catch (error) {
        logger.error('cc-sessions create-task error', { error });
        res.status(500).json({ error: 'create_task_failed' });
      }
    });

    this.app.get('/cc-sessions/statusline', async (req, res) => {
      try {
        if (!this.ctirCore) return res.status(503).json({ error: 'CTIR Core not initialized' });
        const format = String(req.query.format || 'full');
        const context = {
          workspace: { current_dir: process.cwd() },
          model: { display_name: 'Claude Sonnet 4' },
          session_id: 'ctir-session'
        };
        const ccs = this.ctirCore.getCCSessionsIntegration();
        const full = await ccs.generateStatusline(context);
        if (format === 'simple') {
          const simple = ccs.getStatusline().formatSimpleStatusline(await ccs.getStatusline().generateStatusline(context));
          return res.json({ statusline: simple });
        }
        res.json({ statusline: full });
      } catch (error) {
        logger.error('cc-sessions statusline error', { error });
        res.status(500).json({ error: 'statusline_failed' });
      }
    });

    this.app.post('/cc-sessions/block-tool', async (req, res) => {
      try {
        if (!this.ctirCore) return res.status(503).json({ error: 'CTIR Core not initialized' });
        const { toolName, toolInput } = req.body || {};
        if (!toolName) return res.status(400).json({ error: 'toolName_required' });
        const ccs = this.ctirCore.getCCSessionsIntegration();
        const result = await ccs.shouldBlockTool(toolName, toolInput);
        res.json(result);
      } catch (error) {
        logger.error('cc-sessions block-tool error', { error });
        res.status(500).json({ error: 'block_tool_failed' });
      }
    });

    // Route analysis endpoint
    this.app.post('/analyze-task', async (req, res) => {
      try {
        const { messages, model } = req.body;
        
        // Extract task description from messages
        const taskDescription = this.extractTaskDescription(messages);
        
        // Create CTIR task
        const task: CTIRTask = {
          id: `task-${Date.now()}`,
          description: taskDescription,
          category: TaskCategory.DOCUMENTATION,
          complexity: {
            fileCount: 1,
            lineCount: 100,
            contextDeps: 1,
            domainKnowledge: 1,
            totalScore: 0.5
          },
          estimatedTokens: this.estimateTokens(messages)
        };

        // Classify and route
        const enrichedTask = this.classifier.enrich(task);
        const session = this.createMockSession();
        let decision = this.router.decide(enrichedTask, session);

        // Apply delegation policy even if Claude is available (to preserve session budget)
        const policy = this.applyDelegationPolicy(enrichedTask, decision.strategy);
        if (policy.strategy !== decision.strategy) {
          decision = { ...decision, strategy: policy.strategy, reasoning: `Delegation policy: ${policy.reason || 'preserve_budget'}` } as any;
        }

        logger.info('🎯 CTIR Proxy: Routing decision', {
          strategy: decision.strategy,
          confidence: decision.confidence,
          reasoning: decision.reasoning
        });

        res.json({
          success: true,
          routing_decision: decision,
          task_analysis: {
            category: enrichedTask.category,
            complexity_score: enrichedTask.complexity?.totalScore || 0.5,
            estimated_tokens: enrichedTask.estimatedTokens
          }
        });

      } catch (error) {
        logger.error('❌ CTIR Proxy: Analysis failed', { error: error instanceof Error ? error.message : String(error) });
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : String(error)
        });
      }
    });

    // Proxy to Claude API with dynamic routing
    this.app.post('/v1/messages', async (req, res) => {
      try {
        const { messages, model } = req.body;
        // Extra debug to trace routing flow
        logger.info('🛰️  CTIR Proxy: /v1/messages received', {
          hasAuthHeader: Boolean(req.headers.authorization),
          anthropicVersion: req.headers['anthropic-version'] || 'missing',
          userAgent: req.headers['user-agent'] || 'unknown'
        });
        
        // Verifica lo stato della sessione Claude
        if (this.sessionMonitor) {
          const sessionStatus = await this.sessionMonitor.checkClaudeSessionStatus();
          const recommendedModel = await this.sessionMonitor.getRecommendedModel();
          
          logger.info('🎯 CTIR Proxy: Claude session status', {
            isActive: sessionStatus.isActive,
            tokenLimitReached: sessionStatus.tokenLimitReached,
            timeWindowReached: sessionStatus.timeWindowReached,
            recommendedModel: recommendedModel.model,
            reason: recommendedModel.reason
          });

          // Se Claude non è disponibile, instrada direttamente su OpenRouter
          if (!sessionStatus.isActive || sessionStatus.tokenLimitReached || sessionStatus.timeWindowReached) {
            logger.info('🔄 CTIR Proxy: Claude unavailable, routing to OpenRouter', {
              reason: recommendedModel.reason
            });
            
            // Prova un routing specializzato in fallback analizzando il task corrente
            try {
              const taskDescription = this.extractTaskDescription(req.body.messages);
              const task: CTIRTask = {
                id: `task-${Date.now()}`,
                description: taskDescription,
                category: TaskCategory.DOCUMENTATION,
                complexity: { fileCount: 1, lineCount: 100, contextDeps: 1, domainKnowledge: 1, totalScore: 0.5 },
                estimatedTokens: this.estimateTokens(req.body.messages)
              };
              const enrichedTask = this.classifier.enrich(task);
              const session = this.createMockSession();
              const decision = this.router.decide(enrichedTask, session);

              // Aggiorna l'indicatore con la decisione di fallback (specializzata quando possibile)
              try { this.ctirCore?.getModelIndicator().updateRoutingDecision(decision); } catch {}

              if (decision.strategy.startsWith('openrouter_')) {
                await this.proxyToOpenRouter(req, res, decision.strategy, decision.model);
                return;
              }
            } catch (e) {
              logger.warn('Fallback specialized routing failed; using default', { error: e instanceof Error ? e.message : String(e) });
            }

            // Altrimenti, instrada direttamente su OpenRouter con il modello raccomandato
            try {
              this.ctirCore?.getModelIndicator().updateRoutingDecision({
                strategy: 'openrouter_fallback',
                model: recommendedModel.model,
                confidence: 0.6,
                reasoning: recommendedModel.reason
              } as any);
            } catch {}

            await this.proxyToOpenRouterDirect(req, res, recommendedModel.model);
            return;
          }
        }

        // Se Claude è disponibile, usa il routing tradizionale
        const taskDescription = this.extractTaskDescription(messages);
        const task: CTIRTask = {
          id: `task-${Date.now()}`,
          description: taskDescription,
          category: TaskCategory.DOCUMENTATION,
          complexity: {
            fileCount: 1,
            lineCount: 100,
            contextDeps: 1,
            domainKnowledge: 1,
            totalScore: 0.5
          },
          estimatedTokens: this.estimateTokens(messages)
        };

        const enrichedTask = this.classifier.enrich(task);
        const session = this.createMockSession();
        const decision = this.router.decide(enrichedTask, session);

        logger.info('🎯 CTIR Proxy: Routing request (Claude available)', {
          strategy: decision.strategy,
          task: taskDescription.slice(0, 100) + '...'
        });

        // Aggiorna ModelIndicator con la decisione calcolata
        try {
          this.ctirCore?.getModelIndicator().updateRoutingDecision(decision);
        } catch {}

        // Aggiorna ModelIndicator con la decisione calcolata
        try {
          this.ctirCore?.getModelIndicator().updateRoutingDecision(decision);
        } catch {}

        // Route based on decision
        if (decision.strategy === 'claude_direct') {
          // Proxy to Claude API
          await this.proxyToClaude(req, res);
        } else if (decision.strategy.startsWith('openrouter_')) {
          // Route to OpenRouter models
          await this.proxyToOpenRouter(req, res, decision.strategy, decision.model);
        } else if (decision.strategy === 'ccr_local') {
          // Route to OpenRouter (CCR local is deprecated, use OpenRouter instead)
          const model = process.env.NODE_ENV === 'production' 
            ? 'agentica-org/deepcoder-14b-preview' 
            : 'agentica-org/deepcoder-14b-preview:free';
          await this.proxyToOpenRouter(req, res, 'openrouter_efficiency', model);
        } else if (decision.strategy === 'mcp_delegate') {
          // Route to OpenRouter (MCP delegate is deprecated, use OpenRouter instead)
          const model = process.env.NODE_ENV === 'production' 
            ? 'qwen/qwen2.5-coder-32b-instruct' 
            : 'qwen/qwen-2.5-coder-32b-instruct:free';
          await this.proxyToOpenRouter(req, res, 'openrouter_multilang', model);
        } else {
          // Default to Claude
          await this.proxyToClaude(req, res);
        }

      } catch (error) {
        logger.error('❌ CTIR Proxy: Routing failed', { error: error instanceof Error ? error.message : String(error) });
        res.status(500).json({
          error: 'CTIR routing failed',
          details: error instanceof Error ? error.message : String(error)
        });
      }
    });

    // Catch-all proxy for other endpoints
    this.app.use('/', createProxyMiddleware({
      target: 'https://api.anthropic.com',
      changeOrigin: true,
      onProxyReq: (proxyReq, req, res) => {
        logger.info(`🔄 CTIR Proxy: Proxying to Claude API`, {
          method: req.method,
          path: req.path
        });
      },
      onError: (err, req, res) => {
        logger.error('❌ CTIR Proxy: Proxy error', { error: err.message });
        res.status(500).json({ error: 'Proxy error' });
      }
    }));
  }

  private extractTaskDescription(messages: any[]): string {
    if (!messages || messages.length === 0) return 'Unknown task';
    
    // Get the last user message
    const lastMessage = messages[messages.length - 1];
    if (lastMessage?.content) {
      if (typeof lastMessage.content === 'string') {
        return lastMessage.content;
      } else if (Array.isArray(lastMessage.content)) {
        const textContent = lastMessage.content.find((c: any) => c.type === 'text');
        return textContent?.text || 'Unknown task';
      }
    }
    
    return 'Unknown task';
  }

  private extractLastUserText(messages: any[]): string | null {
    if (!Array.isArray(messages)) return null;
    const reversed = [...messages].reverse();
    for (const m of reversed) {
      if (m?.role === 'user') {
        if (typeof m.content === 'string') return m.content;
        if (Array.isArray(m.content)) {
          const t = m.content.find((c: any) => c.type === 'text');
          if (t?.text) return String(t.text);
        }
      }
    }
    return null;
  }

  private estimateTokens(messages: any[]): number {
    // Simple token estimation
    const totalText = messages.map(m => {
      if (typeof m.content === 'string') return m.content;
      if (Array.isArray(m.content)) {
        return m.content.map((c: any) => c.text || '').join(' ');
      }
      return '';
    }).join(' ');
    
    return Math.ceil(totalText.length / 4); // Rough estimation
  }

  private createMockSession(): CTIRSession {
    return {
      id: 'proxy-session',
      tokenBudget: {
        used: 0,
        limit: 100000,
        remaining: 100000
      },
      startTime: new Date(),
      lastActivity: new Date(),
      routingHistory: [],
      contextWindow: {
        size: 200000,
        used: 0
      },
      modelPerformanceMetrics: []
    };
  }

  private async proxyToOpenRouter(req: any, res: any, strategy: string, model?: string) {
    logger.info(`🎯 Routing to OpenRouter ${strategy} (${model})`);
    
    try {
      const apiKey = (process.env.OPEN_ROUTER_API_KEY || "").trim();
      if (!apiKey) throw new Error('OpenRouter API key not configured');
      // Forward to OpenRouter API
      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': 'https://ctir.dev',
          'X-Title': 'CTIR - Claude Task Intelligence Router'
        },
        body: JSON.stringify({
          model: model || this.getDefaultModelForStrategy(strategy),
          messages: req.body.messages || [{
            role: 'user',
            content: this.extractTaskDescription(req.body.messages)
          }],
          temperature: 0.2,
          max_tokens: 2048
        })
      });

      if (!response.ok) {
        throw new Error(`OpenRouter API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();

      // Aggiorna indicatore con il modello effettivo
      try {
        this.ctirCore?.getModelIndicator().updateRoutingDecision({
          strategy,
          model: model || data.model,
          confidence: 0.7
        } as any);
      } catch {}
      
      if (data.choices && data.choices[0] && data.choices[0].message) {
        const text = data.choices[0].message.content ?? '';
        const contentBlocks = Array.isArray(text)
          ? text
          : [{ type: 'text', text: String(text) }];

        // Respond using Anthropic Messages schema
        const payload = {
          id: data.id || `ctir-${Date.now()}`,
          type: 'message',
          role: 'assistant',
          content: contentBlocks,
          model: model || this.getDefaultModelForStrategy(strategy),
          stop_reason: data.choices?.[0]?.finish_reason || 'end_turn',
          stop_sequence: null,
          usage: {
            input_tokens: data.usage?.prompt_tokens || 0,
            output_tokens: data.usage?.completion_tokens || 0
          }
        };

        // Log assistant message to transcript
        try {
          await this.appendTranscript({
            timestamp: new Date().toISOString(),
            isSidechain: false,
            role: 'assistant',
            provider: 'openrouter',
            model: payload.model,
            message: {
              usage: {
                input_tokens: payload.usage.input_tokens || 0,
                output_tokens: payload.usage.output_tokens || 0,
                cache_read_input_tokens: 0,
                cache_creation_input_tokens: 0
              }
            }
          });
        } catch {}

        res.json(payload);
      } else {
        throw new Error('Invalid OpenRouter response format');
      }
    } catch (error) {
      logger.error('❌ OpenRouter API error:', { error: error instanceof Error ? error.message : String(error) });
      res.status(500).json({ error: 'OpenRouter API request failed' });
    }
  }

  private getDefaultModelForStrategy(strategy: string): string {
    // Use free models for development, premium for production
    const isProduction = process.env.NODE_ENV === 'production';
    
    if (isProduction) {
      // Premium models (require data policy configuration)
      switch (strategy) {
        case 'openrouter_technical':
          return 'qwen/qwen3-coder-480b-a35b-instruct';
        case 'openrouter_prototyping':
          return 'openai/gpt-oss-120b';
        case 'openrouter_research':
          return 'google/gemini-2.5-pro-experimental';
        case 'openrouter_multilang':
          return 'qwen/qwen2.5-coder-32b-instruct';
        case 'openrouter_efficiency':
          return 'agentica-org/deepcoder-14b-preview';
        default:
          return 'qwen/qwen2.5-coder-32b-instruct';
      }
    } else {
      // Free models for development
      switch (strategy) {
        case 'openrouter_technical':
          return 'qwen/qwen-2.5-coder-32b-instruct:free';
        case 'openrouter_prototyping':
          return 'openai/gpt-oss-120b:free';
        case 'openrouter_research':
          return 'qwen/qwen-2.5-coder-32b-instruct:free';
        case 'openrouter_multilang':
          return 'qwen/qwen-2.5-coder-32b-instruct:free';
        case 'openrouter_efficiency':
          return 'agentica-org/deepcoder-14b-preview:free';
        default:
          return 'qwen/qwen-2.5-coder-32b-instruct:free';
      }
    }
  }

  private async proxyToOpenRouterDirect(req: any, res: any, model: string) {
    logger.info('🔄 CTIR Proxy: Routing directly to OpenRouter', { model });
    
    try {
      const apiKey = (process.env.OPEN_ROUTER_API_KEY || "").trim();
      if (!apiKey) {
        throw new Error('OpenRouter API key not configured');
      }

      // Prepara la richiesta per OpenRouter
      const openRouterRequest = {
        model: model,
        messages: req.body.messages,
        max_tokens: req.body.max_tokens || 4000,
        temperature: req.body.temperature || 0.7,
        stream: false
      };

      logger.info('🔄 CTIR Proxy: Sending request to OpenRouter', {
        model: model,
        messageCount: req.body.messages?.length || 0
      });

      const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://ctir.local',
          'X-Title': 'CTIR Proxy'
        },
        body: JSON.stringify(openRouterRequest)
      });

      if (!response.ok) {
        const errorText = await response.text();
        logger.error('❌ CTIR Proxy: OpenRouter API error', {
          status: response.status,
          statusText: response.statusText,
          error: errorText
        });
        throw new Error(`OpenRouter API error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();

      // Aggiorna indicatore
      try {
        this.ctirCore?.getModelIndicator().updateRoutingDecision({
          strategy: 'openrouter_direct',
          model: data.model || model,
          confidence: 0.6
        } as any);
      } catch {}
      
      logger.info('✅ CTIR Proxy: OpenRouter response received', {
        model: data.model,
        usage: data.usage
      });

      // Restituisci la risposta in formato compatibile con Claude (content come array di blocchi)
      const text = data.choices?.[0]?.message?.content ?? '';
      const contentBlocks = Array.isArray(text)
        ? text
        : [{ type: 'text', text: String(text) }];

      const payload2 = {
        id: data.id || `ctir-${Date.now()}`,
        type: 'message',
        role: 'assistant',
        content: contentBlocks,
        model: data.model,
        stop_reason: data.choices?.[0]?.finish_reason || 'end_turn',
        stop_sequence: null,
        usage: {
          input_tokens: data.usage?.prompt_tokens || 0,
          output_tokens: data.usage?.completion_tokens || 0
        }
      };

      try {
        await this.appendTranscript({
          timestamp: new Date().toISOString(),
          isSidechain: false,
          role: 'assistant',
          provider: 'openrouter',
          model: payload2.model,
          message: {
            usage: {
              input_tokens: payload2.usage.input_tokens || 0,
              output_tokens: payload2.usage.output_tokens || 0,
              cache_read_input_tokens: 0,
              cache_creation_input_tokens: 0
            }
          }
        });
      } catch {}

      res.json(payload2);

    } catch (error) {
      logger.error('❌ CTIR Proxy: OpenRouter direct routing failed', { error });
      res.status(500).json({
        error: 'OpenRouter routing failed',
        details: error instanceof Error ? error.message : String(error)
      });
    }
  }

  private async proxyToClaude(req: any, res: any) {
    logger.info('🎯 Routing to Claude API');
    
    try {
      // Use Claude Haiku for simple tasks, Sonnet for complex ones
      const taskDescription = this.extractTaskDescription(req.body.messages);
      const isSimpleTask = taskDescription.length < 50 && !taskDescription.includes('complex');
      
      const model = isSimpleTask ? 'claude-3-5-haiku-20241022' : 'claude-3-5-sonnet-20241022';
      
      logger.info(`🎯 Using ${model} for task: ${taskDescription.substring(0, 30)}...`);
      
      // Extract API key from Authorization header; fallback to env CLAUDE_API_KEY, then ANTHROPIC_API_KEY for compatibility
      const authHeader = req.headers.authorization;
      const apiKey = authHeader
        ? authHeader.replace('Bearer ', '')
        : (process.env.CLAUDE_API_KEY || process.env.ANTHROPIC_API_KEY || '');
      
      if (!apiKey) {
        throw new Error('No API key found in request headers or environment');
      }
        // Append user message to transcript (last user part)
        try {
          const last = Array.isArray(messages) ? messages[messages.length - 1] : null;
          if (last && last.role === 'user') {
            await this.appendTranscript({
              timestamp: new Date().toISOString(),
              isSidechain: false,
              role: 'user',
              content: last.content
            });
          }
        } catch {}
      
      // Ensure anthropic-version is present
      const anthropicVersion = (req.headers['anthropic-version'] as string) || '2023-06-01';

      // Forward to actual Claude API
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': anthropicVersion
        },
        body: JSON.stringify({
          ...req.body,
          model: model
        })
      });

      const data = await response.json();

      // Aggiorna indicatore
      try {
        this.ctirCore?.getModelIndicator().updateRoutingDecision({
          strategy: 'claude_direct',
          model: model,
          confidence: isSimpleTask ? 0.7 : 0.85
        } as any);
      } catch {}
      // Log assistant message to transcript
      try {
        const usage = data.usage || {};
        await this.appendTranscript({
          timestamp: new Date().toISOString(),
          isSidechain: false,
          role: 'assistant',
          provider: 'anthropic',
          model: data.model,
          message: {
            usage: {
              input_tokens: usage.input_tokens || 0,
              output_tokens: usage.output_tokens || 0,
              cache_read_input_tokens: usage.cache_read_input_tokens || 0,
              cache_creation_input_tokens: usage.cache_creation_input_tokens || 0
            }
          }
        });
      } catch {}

      res.status(response.status).json(data);
    } catch (error) {
      logger.error('❌ Claude API error:', { error: error instanceof Error ? error.message : String(error) });
      res.status(500).json({ error: 'Claude API request failed' });
    }
  }


  start(): void {
    this.app.listen(this.port, () => {
      logger.info(`🚀 CTIR Proxy started on port ${this.port}`);
      logger.info(`📊 Health check: http://localhost:${this.port}/health`);
      logger.info(`🔍 Task analysis: http://localhost:${this.port}/analyze-task`);
    });
  }
}

// Utilities for transcript logging
import { mkdirSync as fsMkdirSync, appendFileSync as fsAppendFileSync } from 'fs';
import { join as pathJoin } from 'path';

interface TranscriptEntry {
  timestamp: string;
  isSidechain: boolean;
  role: 'user' | 'assistant' | 'system';
  provider?: string;
  model?: string;
  content?: any;
  message?: { usage?: { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number } };
}

        // cc-sessions: enrich with additional context from user message hook
        try {
          const lastUser = this.extractLastUserText(messages);
          if (lastUser) {
            const day = new Date().toISOString().slice(0,10);
            const transcriptPath = pathJoin(this.transcriptDir, `ctir-${day}.jsonl`);
            const extra = await this.ccsHooks.runUserMessageHook(lastUser, transcriptPath);
            if (extra && extra.trim().length > 0) {
              req.body.messages = [
                { role: 'system', content: extra },
                ...(Array.isArray(req.body.messages) ? req.body.messages : [])
              ];
            }
          }
        } catch (e) {
          logger.warn('cc-sessions user-message hook failed', { error: e instanceof Error ? e.message : String(e) });
        }
CTIRProxy.prototype['appendTranscript'] = async function(entry: TranscriptEntry) {
  try {
    // Ensure dir exists
    fsMkdirSync(this.transcriptDir, { recursive: true });
    const day = new Date().toISOString().slice(0,10);
    const file = pathJoin(this.transcriptDir, `ctir-${day}.jsonl`);
    fsAppendFileSync(file, JSON.stringify(entry) + '\n', { encoding: 'utf8' });
  } catch {}
};

// Start the proxy if this file is run directly
if (require.main === module) {
  const proxy = new CTIRProxy();
  proxy.start();
}
