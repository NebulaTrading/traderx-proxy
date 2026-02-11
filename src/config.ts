// ─────────────────────────────────────────────────────────
// Proxy Configuration
// ─────────────────────────────────────────────────────────

export const DEFAULT_PORT = 3847;

export const VENUE_TARGETS: Record<string, string> = {
  binance: 'https://fapi.binance.com',
  bybit: 'https://api.bybit.com',
  hyperliquid: 'https://api.hyperliquid.xyz',
  lighter: 'https://mainnet.zklighter.elliot.ai',
  edgex: 'https://pro.edgex.exchange',
};

export const WS_TARGETS: Record<string, { target: string; rewritePath: string }> = {
  'edgex-private-ws': {
    target: 'wss://quote.edgex.exchange',
    rewritePath: '/api/v1/private/ws',
  },
};
