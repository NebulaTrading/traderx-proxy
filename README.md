# TRADERX Proxy

Local CORS proxy for [TRADERX](https://traderx.trade) trading terminal.

Runs on your machine and forwards API requests to exchanges using **your own IP**. No API keys are stored or logged.

## Requirements

- **Node.js** v18+
- **Python 3** + `lighter-sdk` (only needed for Lighter exchange)

## Quick Start

```bash
git clone https://github.com/NebulaTrading/traderx-proxy.git
cd traderx-proxy
npm install
npm start
```

The proxy starts on port `3847` by default.

## Lighter Exchange Support

To trade on Lighter, install the Python SDK:

```bash
pip install lighter-sdk
```

## Configuration

| Env Variable | Default | Description |
|---|---|---|
| `TRADERX_PROXY_PORT` | `3847` | Proxy server port |

## Supported Exchanges

| Exchange | Target |
|---|---|
| Binance Futures | `fapi.binance.com` |
| Bybit | `api.bybit.com` |
| Hyperliquid | `api.hyperliquid.xyz` |
| Lighter | `mainnet.zklighter.elliot.ai` |
| EdgeX | `pro.edgex.exchange` |

## Usage with TRADERX

1. Start this proxy on your computer
2. Open [app.traderx.trade](https://app.traderx.trade)
3. Go to Dashboard → Proxy → select **Local Proxy**
4. Click **Test** to verify connection
