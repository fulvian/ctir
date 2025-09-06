import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { logger } from '@/utils/logger';
import { getOpenRouterKey } from '@/utils/secrets';

export class CTIRProxy {
  private app = express();
  private port = 3001;

  constructor() {
    this.app.use(express.json());
    this.setupRoutes();
  }

  private setupRoutes() {
    this.app.get('/health', (req, res) => {
      res.json({ status: 'ok' });
    });

    const openRouterKey = getOpenRouterKey();

    if (!openRouterKey) {
      logger.error('OpenRouter API Key is not available. Proxy will not work.');
      this.app.use((req, res) => {
        res.status(500).json({ error: 'OpenRouter API Key not configured on the server.' });
      });
      return;
    }

    const proxy = createProxyMiddleware({
      target: 'https://openrouter.ai/api/v1',
      changeOrigin: true,
      pathRewrite: { '^/v1': '/v1/chat/completions' },
      onProxyReq: (proxyReq, req, res) => {
        proxyReq.setHeader('Authorization', `Bearer ${openRouterKey}`);
        logger.info('Proxying request to OpenRouter');
      },
      onError: (err, req, res) => {
        logger.error('Proxy error', { error: err });
        res.status(500).json({ error: 'Proxy error' });
      }
    });

    this.app.use('/v1', proxy);
  }

  public start() {
    this.app.listen(this.port, () => {
      logger.info(`Minimal CTIR Proxy listening on port ${this.port}`);
    });
  }
}