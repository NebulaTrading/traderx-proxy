#!/usr/bin/env node
// ─────────────────────────────────────────────────────────
// traderx-proxy — Local CORS proxy for TRADERX terminal
// ─────────────────────────────────────────────────────────
//
// Runs on user's machine. Forwards REST API calls to exchanges.
// No API keys are stored or logged.
// ─────────────────────────────────────────────────────────

import express from 'express';
import cors from 'cors';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { DEFAULT_PORT, VENUE_TARGETS, WS_TARGETS } from './config.js';
import { lighterBridgeHandler } from './lighter-bridge.js';

const port = parseInt(process.env.TRADERX_PROXY_PORT || '', 10) || DEFAULT_PORT;
const app = express();

// ─── CORS ───────────────────────────────────────────────
app.use(cors({
  origin: true,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: '*',
  exposedHeaders: '*',
}));

// ─── Health Check ───────────────────────────────────────
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', version: '1.0.0', port });
});

// ─── Lighter Python Bridge ──────────────────────────────
app.post('/proxy/lighter-exec/order', express.json(), lighterBridgeHandler);

// ─── Venue REST Proxies ─────────────────────────────────
for (const [venue, target] of Object.entries(VENUE_TARGETS)) {
  app.use(
    `/proxy/${venue}`,
    createProxyMiddleware({
      target,
      changeOrigin: true,
      secure: true,
      pathRewrite: { [`^/proxy/${venue}`]: '' },
      on: {
        error: (err, _req, res) => {
          console.error(`[proxy/${venue}] ${err.message}`);
          if (res && 'status' in res && typeof res.status === 'function') {
            (res as express.Response).status(502).json({
              error: 'proxy_error',
              venue,
              message: err.message,
            });
          }
        },
      },
    }),
  );
}

// ─── Start Server ───────────────────────────────────────
const server = app.listen(port, () => {
  console.log('');
  console.log('  ┌──────────────────────────────────────────┐');
  console.log(`  │  TRADERX Proxy running on port ${port}       │`);
  console.log('  ├──────────────────────────────────────────┤');
  console.log(`  │  Health:  http://localhost:${port}/health    │`);
  console.log('  │  Venues:  binance bybit hyperliquid      │');
  console.log('  │           lighter edgex                  │');
  console.log('  └──────────────────────────────────────────┘');
  console.log('');
});

// ─── WebSocket Proxies ──────────────────────────────────
for (const [slug, cfg] of Object.entries(WS_TARGETS)) {
  const wsProxy = createProxyMiddleware({
    target: cfg.target,
    changeOrigin: true,
    ws: true,
    secure: true,
    pathRewrite: { [`^/proxy/${slug}`]: cfg.rewritePath },
  });
  app.use(`/proxy/${slug}`, wsProxy);

  server.on('upgrade', (req, socket, head) => {
    if (req.url?.startsWith(`/proxy/${slug}`)) {
      (wsProxy as any).upgrade(req, socket, head);
    }
  });
}

// ─── Graceful Shutdown ──────────────────────────────────
process.on('SIGINT', () => {
  console.log('\n[traderx-proxy] Shutting down...');
  server.close();
  process.exit(0);
});

process.on('SIGTERM', () => {
  server.close();
  process.exit(0);
});
