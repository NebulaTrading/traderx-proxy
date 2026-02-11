// ─────────────────────────────────────────────────────────
// Lighter Execution Bridge — Python subprocess for EdDSA signing
// ─────────────────────────────────────────────────────────
//
// Requires: python3 -m pip install lighter-sdk
// ─────────────────────────────────────────────────────────

import { spawn } from 'child_process';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Python bridge script — bundled in scripts/ folder
const BRIDGE_SCRIPT = resolve(__dirname, '../scripts/lighter_exec_bridge.py');

function runLighterBridge(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  return new Promise((resolveResult, rejectResult) => {
    const pythonCmd = process.platform === 'win32' ? 'python' : 'python3';
    const proc = spawn(pythonCmd, [BRIDGE_SCRIPT], { stdio: ['pipe', 'pipe', 'pipe'] });

    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });
    proc.on('error', (err) => rejectResult(err));
    proc.on('close', (code) => {
      if (code !== 0) {
        rejectResult(new Error(stderr.trim() || `lighter bridge exited with code ${code}`));
        return;
      }
      try {
        resolveResult(JSON.parse(stdout) as Record<string, unknown>);
      } catch (err) {
        rejectResult(err);
      }
    });

    proc.stdin.write(JSON.stringify(payload));
    proc.stdin.end();
  });
}

export async function lighterBridgeHandler(req: Request, res: Response): Promise<void> {
  try {
    const payload = (req.body || {}) as Record<string, unknown>;
    const result = await runLighterBridge(payload);
    const ok = result['ok'] === true;
    res.status(ok ? 200 : 400).json(result);
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}
