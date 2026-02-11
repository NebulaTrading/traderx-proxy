#!/usr/bin/env python3
"""
Local Lighter execution bridge.

Reads a JSON payload from stdin, signs/sends a Lighter order via lighter-sdk,
and writes a JSON response to stdout.
"""

import asyncio
import json
import sys
from typing import Any

try:
    from lighter.signer_client import SignerClient
    SIGNER_IMPORT_ERROR: str | None = None
except Exception as exc:  # noqa: BLE001
    SignerClient = None  # type: ignore[assignment]
    SIGNER_IMPORT_ERROR = str(exc)


def _to_int(value: Any, name: str) -> int:
    try:
        return int(value)
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"invalid {name}") from exc


def _to_bool(value: Any) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value != 0
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in {"1", "true", "yes"}:
            return True
        if lowered in {"0", "false", "no"}:
            return False
    return False


def _mask_key(key: str) -> str:
    """Show first 4 and last 4 chars of a key for diagnostics."""
    if len(key) <= 12:
        return "***"
    return f"{key[:4]}...{key[-4:]}({len(key)}ch)"


async def _handle(payload: dict[str, Any]) -> dict[str, Any]:
    if SIGNER_IMPORT_ERROR is not None or SignerClient is None:
        return {
            "ok": False,
            "error": f"lighter-sdk import failed: {SIGNER_IMPORT_ERROR}. Install with: python3 -m pip install --break-system-packages --user lighter-sdk",
        }

    base_url = str(payload.get("baseUrl") or "https://mainnet.zklighter.elliot.ai")
    api_secret = str(payload.get("apiSecret") or "").strip()
    account_index = _to_int(payload.get("accountIndex"), "accountIndex")
    api_key_index = _to_int(payload.get("apiKeyIndex", 0), "apiKeyIndex")

    if not api_secret:
        return {"ok": False, "error": "missing apiSecret"}
    clean_secret = api_secret[2:] if api_secret.startswith("0x") else api_secret
    if len(clean_secret) != 80:
        return {
            "ok": False,
            "error": f"invalid apiSecret length: got {len(clean_secret)} hex chars, expected 80 (40 bytes). key={_mask_key(api_secret)}",
        }
    if any(c not in "0123456789abcdefABCDEF" for c in clean_secret):
        return {"ok": False, "error": f"invalid apiSecret: contains non-hex chars. key={_mask_key(api_secret)}"}

    market_index = _to_int(payload.get("marketIndex"), "marketIndex")
    client_order_index = _to_int(payload.get("clientOrderIndex", 0), "clientOrderIndex")
    base_amount = _to_int(payload.get("baseAmount"), "baseAmount")
    price = _to_int(payload.get("price"), "price")
    is_ask = _to_bool(payload.get("isAsk"))
    order_type = _to_int(payload.get("orderType"), "orderType")
    time_in_force = _to_int(payload.get("timeInForce"), "timeInForce")
    reduce_only = _to_bool(payload.get("reduceOnly", False))
    trigger_price = _to_int(payload.get("triggerPrice", 0), "triggerPrice")
    order_expiry = _to_int(payload.get("orderExpiry", 0), "orderExpiry")

    diag: dict[str, Any] = {
        "account_index": account_index,
        "api_key_index": api_key_index,
        "key_preview": _mask_key(api_secret),
        "market_index": market_index,
        "base_amount": base_amount,
        "price": price,
    }

    signer: SignerClient | None = None
    try:
        signer = SignerClient(
            base_url,
            account_index=account_index,
            api_private_keys={api_key_index: api_secret},
        )
        diag["client_created"] = True

        # Capture initial nonce for diagnostics
        try:
            nm = signer.nonce_manager
            diag["nonce_state"] = {k: v for k, v in nm.nonce.items()}
        except Exception:  # noqa: BLE001
            pass

        # Let the SDK decorator auto-manage api_key_index and nonce.
        _, response, err = await signer.create_order(
            market_index=market_index,
            client_order_index=client_order_index,
            base_amount=base_amount,
            price=price,
            is_ask=is_ask,
            order_type=order_type,
            time_in_force=time_in_force,
            reduce_only=reduce_only,
            trigger_price=trigger_price,
            order_expiry=order_expiry,
        )
        if err:
            return {"ok": False, "error": str(err), "diag": diag}
        if response is None:
            return {"ok": False, "error": "empty lighter response", "diag": diag}

        response_dict = response.to_dict() if hasattr(response, "to_dict") else {}
        resp_code = getattr(response, "code", None) or response_dict.get("code")
        diag["resp_code"] = resp_code

        if resp_code is not None and resp_code != 200:
            resp_msg = getattr(response, "message", None) or response_dict.get("message", "")
            return {
                "ok": False,
                "error": f"Lighter API error code={resp_code} message='{resp_msg}'",
                "diag": diag,
            }

        return {
            "ok": True,
            "txHash": response_dict.get("tx_hash", ""),
            "response": response_dict,
            "diag": diag,
        }
    except Exception as exc:  # noqa: BLE001
        diag["exception"] = f"{type(exc).__name__}: {exc}"
        return {"ok": False, "error": str(exc), "diag": diag}
    finally:
        if signer is not None:
            try:
                await signer.close()
            except Exception:  # noqa: BLE001
                pass


def _main() -> int:
    try:
        raw = sys.stdin.read()
        payload = json.loads(raw) if raw else {}
        result = asyncio.run(_handle(payload))
    except Exception as exc:  # noqa: BLE001
        result = {"ok": False, "error": str(exc)}
    sys.stdout.write(json.dumps(result))
    sys.stdout.flush()
    return 0


if __name__ == "__main__":
    raise SystemExit(_main())
