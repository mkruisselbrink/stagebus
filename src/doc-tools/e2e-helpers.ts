// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Zero-Playwright-runtime E2E and documentation-script helpers: synchronous localhost port
 * resolution (`resolveE2eServer`), Vite preview server lifecycle (`startVitePreviewServer`),
 * and bidirectional Markdown screenshot scene validation (`validateRegisteredScenes`).
 */

import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import path from 'node:path';

/** Port and reuse decision returned by {@link resolveE2eServer}. */
export interface ResolvedE2eServer {
  /** Selected localhost TCP port for the E2E web server. */
  readonly port: number;
  /** Whether Playwright may reuse an already-running server on `port`. */
  readonly reuseExistingServer: boolean;
}

/** Options configuring {@link startVitePreviewServer}. */
export interface StartVitePreviewServerOptions {
  /** Working directory containing `node_modules/.bin/vite` and the built `dist/` bundle. */
  readonly cwd: string;
  /** TCP port passed to `vite preview --port <port> --strictPort`. */
  readonly port: number;
  /** Optional explicit path to the Vite CLI script; defaults to `<cwd>/node_modules/.bin/vite`. */
  readonly viteBin?: string;
  /** Optional host passed to `--host` (e.g. `'127.0.0.1'`). */
  readonly host?: string;
  /** Startup readiness timeout in milliseconds. Defaults to `15000`. */
  readonly timeoutMs?: number;
  /** Optional human-readable app label used in error messages. Defaults to `'Vite'`. */
  readonly label?: string;
}

/** Running Vite preview server handle returned by {@link startVitePreviewServer}. */
export interface VitePreviewServer {
  /** Underlying spawned child process. */
  readonly process: ChildProcess;
  /** Base URL where the preview server is listening. */
  readonly url: string;
  /** Terminates the preview server process via `SIGTERM`. */
  stop(): void;
}

/** Probe status returned when checking whether `defaultPort` is already serving `appTag`. */
export type E2eServerProbeResult = 'match' | 'other' | 'free';

/**
 * Synchronously resolves a Playwright `webServer` port and reuse flag by probing
 * `http://localhost:<defaultPort>/` for `appTag`.
 *
 * - In CI (`process.env.CI`), always returns `{ port: defaultPort, reuseExistingServer: false }`.
 * - If another application is already listening on `defaultPort` (HTML does not include `appTag`),
 *   returns `{ port: fallbackPort, reuseExistingServer: false }`.
 * - Otherwise returns `{ port: defaultPort, reuseExistingServer: true }`.
 */
export function resolveE2eServer(
  defaultPort: number,
  fallbackPort: number,
  appTag: string,
  probeFn?: (url: string, appTag: string) => E2eServerProbeResult,
): ResolvedE2eServer {
  if (process.env.CI) {
    return { port: defaultPort, reuseExistingServer: false };
  }
  const url = `http://localhost:${defaultPort}/`;
  let status: E2eServerProbeResult;
  if (probeFn) {
    status = probeFn(url, appTag);
  } else {
    const script = [
      `fetch(${JSON.stringify(url)})`,
      `.then((r) => r.text())`,
      `.then((t) => process.stdout.write(t.includes(${JSON.stringify(appTag)}) ? 'match' : 'other'))`,
      `.catch(() => process.stdout.write('free'))`,
    ].join('');
    const probe = spawnSync(process.execPath, ['-e', script], {
      encoding: 'utf8',
      timeout: 1000,
    });
    const out = (probe.stdout || '').trim();
    status = out === 'match' || out === 'other' ? out : 'free';
  }
  if (status === 'other') {
    return { port: fallbackPort, reuseExistingServer: false };
  }
  return { port: defaultPort, reuseExistingServer: true };
}

/**
 * Spawns `vite preview --port <port> --strictPort` and resolves once Vite prints the listening
 * port on stdout. Rejects on startup timeout or early non-zero exit.
 */
export function startVitePreviewServer(
  options: StartVitePreviewServerOptions,
): Promise<VitePreviewServer> {
  const { cwd, port, host, timeoutMs = 15000, label = 'Vite' } = options;
  const viteBin = options.viteBin ?? path.join(cwd, 'node_modules/.bin/vite');
  const args = [viteBin, 'preview', '--port', String(port), '--strictPort'];
  if (host) {
    args.push('--host', host);
  }
  const proc = spawn(process.execPath, args, {
    cwd,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const url = `http://${host ?? 'localhost'}:${port}`;

  return new Promise((resolve, reject) => {
    let settled = false;
    let stderrBuf = '';

    const finish = (fn: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn();
    };

    const timer = setTimeout(() => {
      proc.kill('SIGTERM');
      finish(() =>
        reject(new Error(`Timed out starting ${label} preview on port ${port}: ${stderrBuf}`)),
      );
    }, timeoutMs);

    proc.stdout?.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes(String(port))) {
        finish(() =>
          resolve({
            process: proc,
            url,
            stop: () => {
              proc.kill('SIGTERM');
            },
          }),
        );
      }
    });
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderrBuf += chunk.toString();
    });
    proc.on('error', (err) => {
      finish(() => reject(err));
    });
    proc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        finish(() => reject(new Error(`${label} preview exited early (${code}): ${stderrBuf}`)));
      }
    });
  });
}

/**
 * Validates a strict bidirectional match between `scene:` entries declared in Markdown
 * screenshot specs and `registeredSceneIds` implemented by a screenshot generator script.
 * Throws if any Markdown scene is unregistered or any registered scene has no Markdown spec.
 */
export function validateRegisteredScenes(
  specs: readonly { readonly scene?: string }[],
  registeredSceneIds: Iterable<string>,
): void {
  const registered =
    registeredSceneIds instanceof Set ? registeredSceneIds : new Set(registeredSceneIds);
  const specScenes = new Set(specs.map((s) => s.scene).filter((s): s is string => Boolean(s)));

  for (const scene of specScenes) {
    if (!registered.has(scene)) {
      throw new Error(`Unknown scene "${scene}" in Markdown <!-- screenshot --> spec`);
    }
  }
  for (const reg of registered) {
    if (!specScenes.has(reg)) {
      throw new Error(`Registered scene "${reg}" has no Markdown <!-- screenshot --> spec`);
    }
  }
}
