import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));
const catalog = JSON.parse(
  readFileSync(new URL('./src/data/catalog.json', import.meta.url), 'utf-8')
);

function emitVersionJsonPlugin(): Plugin {
  const payload = JSON.stringify(
    {
      appVersion: pkg.version,
      dataVersion: catalog.meta?.dataVersion || '',
      builtAt: new Date().toISOString(),
    },
    null,
    2
  );

  return {
    name: 'emit-version-json',
    buildStart() {
      mkdirSync(resolve(process.cwd(), 'public'), { recursive: true });
      writeFileSync(resolve(process.cwd(), 'public/version.json'), payload, 'utf-8');
    },
    closeBundle() {
      mkdirSync(resolve(process.cwd(), 'dist'), { recursive: true });
      writeFileSync(resolve(process.cwd(), 'dist/version.json'), payload, 'utf-8');
    },
  };
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function readJsonBody(req: IncomingMessage, maxBytes = 5 * 1024 * 1024): Promise<unknown> {
  return new Promise((resolveBody, rejectBody) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        rejectBody(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf-8');
        resolveBody(raw ? JSON.parse(raw) : {});
      } catch (err) {
        rejectBody(err);
      }
    });
    req.on('error', rejectBody);
  });
}

function runProcess(
  cmd: string,
  args: string[],
  cwd: string,
  useShell = false
): Promise<{ ok: boolean; exitCode: number; output: string }> {
  return new Promise((resolveProc) => {
    const child = spawn(cmd, args, { cwd, shell: useShell });
    let out = '';
    child.stdout.on('data', (d: Buffer) => {
      out += d.toString('utf-8');
    });
    child.stderr.on('data', (d: Buffer) => {
      out += d.toString('utf-8');
    });
    child.on('error', (err) => {
      resolveProc({ ok: false, exitCode: 1, output: `${out}\n${String(err)}`.trim() });
    });
    child.on('close', (code) => {
      resolveProc({ ok: code === 0, exitCode: code ?? 1, output: out.trim() });
    });
  });
}

function devRatingsPlugin(): Plugin {
  const root = process.cwd();
  const ratingsPath = resolve(root, 'src/data/ratings-override.json');
  const scriptPath = resolve(root, 'scripts/auto-push-ratings.py');
  const validWeaponIds = new Set<string>((catalog.weapons as Array<{ id: string }>).map((w) => w.id));
  const validStratIds = new Set<string>((catalog.stratagems as Array<{ id: string }>).map((s) => s.id));
  const allowedFields = new Set([
    'crowdClear',
    'antiTank',
    'demolition',
    'control',
    'sustain',
    'selfDefense',
    'chaffClear',
    'mediumKill',
  ]);
  let busyOp: string | null = null;

  function querySchedule() {
    try {
      const raw = execFileSync('python', [scriptPath, '--status-schedule'], {
        cwd: root,
        encoding: 'utf-8',
      });
      return JSON.parse(raw);
    } catch {
      return { supported: false, enabled: false, taskName: 'HD2BuilderAutoPushRatings', nextRun: null, scheduleSummary: 'Unavailable' };
    }
  }

  function readGitState() {
    const safeGit = (args: string[], fallback = '') => {
      try {
        return execFileSync('git', args, { cwd: root, encoding: 'utf-8' }).trim();
      } catch {
        return fallback;
      }
    };
    const branch = safeGit(['rev-parse', '--abbrev-ref', 'HEAD'], 'unknown');
    const ratingsStatus = safeGit(['status', '--porcelain', '--', 'src/data/ratings-override.json']);
    const allStatus = safeGit(['status', '--porcelain']);
    const otherDirtyFiles = allStatus
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter((l) => l && !l.endsWith('src/data/ratings-override.json'));
    const aheadRaw = safeGit(['rev-list', '--count', '@{u}..HEAD'], '0');
    const aheadCount = /^\d+$/.test(aheadRaw) ? Number(aheadRaw) : 0;
    const lastCommitRaw = safeGit(['log', '-1', '--format=%h|%s|%ci'], '');
    const [hash = '', subject = '', date = ''] = lastCommitRaw.split('|');
    return {
      branch,
      dirtyRatings: Boolean(ratingsStatus),
      otherDirtyFiles,
      aheadCount,
      lastCommit: hash ? { hash, subject, date } : null,
    };
  }

  return {
    name: 'dev-ratings-api',
    configureServer(server) {
      if (process.env.HD2_OPEN_DEV === '1') {
        server.httpServer?.once('listening', () => {
          const addrInfo = server.httpServer?.address();
          const port =
            addrInfo && typeof addrInfo === 'object' ? addrInfo.port : 5173;
          const devUrl = `http://localhost:${port}/#/dev`;
          if (process.platform === 'win32') {
            spawn('cmd.exe', ['/c', 'start', '""', devUrl], {
              windowsVerbatimArguments: true,
              stdio: 'ignore',
              detached: true,
            }).unref();
          } else {
            const opener = process.platform === 'darwin' ? 'open' : 'xdg-open';
            spawn(opener, [devUrl], { stdio: 'ignore', detached: true }).unref();
          }
        });
      }

      server.middlewares.use(async (req, res, next) => {
        const url = req.url?.split('?')[0] || '';
        if (!url.startsWith('/__dev/')) {
          next();
          return;
        }
        const addr = req.socket.remoteAddress || '';
        if (addr !== '127.0.0.1' && addr !== '::1' && addr !== '::ffff:127.0.0.1') {
          sendJson(res, 403, { error: 'Forbidden: loopback only' });
          return;
        }

        try {
          if (req.method === 'GET' && url === '/__dev/state') {
            const overrides = JSON.parse(readFileSync(ratingsPath, 'utf-8'));
            let headOverrides = overrides;
            try {
              const headRaw = execFileSync('git', ['show', 'HEAD:src/data/ratings-override.json'], {
                cwd: root,
                encoding: 'utf-8',
              });
              headOverrides = JSON.parse(headRaw);
            } catch {
              // fallback to disk
            }
            sendJson(res, 200, {
              overrides,
              headOverrides,
              git: readGitState(),
              schedule: querySchedule(),
            });
            return;
          }

          if (req.method === 'POST' && url === '/__dev/ratings') {
            const body = (await readJsonBody(req)) as Record<string, unknown>;
            if (!body || typeof body !== 'object' || !body.weapons || !body.stratagems) {
              sendJson(res, 400, { error: 'Invalid payload: missing weapons/stratagems' });
              return;
            }
            for (const [sec, validSet] of [
              ['weapons', validWeaponIds],
              ['stratagems', validStratIds],
            ] as const) {
              const secObj = body[sec] as Record<string, Record<string, unknown>>;
              if (!secObj || typeof secObj !== 'object') {
                sendJson(res, 400, { error: `Invalid section ${sec}` });
                return;
              }
              for (const [id, entry] of Object.entries(secObj)) {
                if (!validSet.has(id)) {
                  sendJson(res, 400, { error: `Unknown ${sec} ID: ${id}` });
                  return;
                }
                if (entry.chaos !== undefined) {
                  if (typeof entry.chaos !== 'number' || !Number.isFinite(entry.chaos) || entry.chaos < 0 || entry.chaos > 10) {
                    sendJson(res, 400, { error: `Invalid chaos for ${id}` });
                    return;
                  }
                }
                for (const scope of ['all', 'terminids', 'automatons', 'illuminate']) {
                  const sc = entry[scope] as Record<string, unknown> | undefined;
                  if (!sc) continue;
                  for (const [fk, fv] of Object.entries(sc)) {
                    if (!allowedFields.has(fk) || typeof fv !== 'number' || !Number.isFinite(fv) || fv < 0 || fv > 10) {
                      sendJson(res, 400, { error: `Invalid field ${id}.${scope}.${fk}` });
                      return;
                    }
                  }
                }
              }
            }
            const serialized = `${JSON.stringify(body, null, 2)}\n`;
            const tmpPath = `${ratingsPath}.tmp`;
            writeFileSync(tmpPath, serialized, 'utf-8');
            renameSync(tmpPath, ratingsPath);
            sendJson(res, 200, { ok: true, savedAt: new Date().toISOString() });
            return;
          }

          if (req.method === 'POST' && url === '/__dev/test') {
            if (busyOp) {
              sendJson(res, 409, { ok: false, error: `Busy running ${busyOp}` });
              return;
            }
            busyOp = 'test';
            try {
              const result = await runProcess('pnpm', ['test'], root, process.platform === 'win32');
              sendJson(res, 200, result);
            } finally {
              busyOp = null;
            }
            return;
          }

          if (req.method === 'POST' && url === '/__dev/push') {
            if (busyOp) {
              sendJson(res, 409, { ok: false, error: `Busy running ${busyOp}` });
              return;
            }
            const body = (await readJsonBody(req)) as { message?: string; skipTest?: boolean };
            const args = [scriptPath];
            if (body.skipTest) args.push('--skip-test');
            if (body.message && body.message.trim()) {
              args.push('--message', body.message.trim());
            }
            busyOp = 'push';
            try {
              const result = await runProcess('python', args, root, false);
              sendJson(res, 200, result);
            } finally {
              busyOp = null;
            }
            return;
          }

          if (req.method === 'POST' && url === '/__dev/schedule') {
            const body = (await readJsonBody(req)) as {
              action?: 'install' | 'remove';
              freq?: 'daily' | 'weekly';
              time?: string;
              day?: string;
            };
            const args = [scriptPath];
            if (body.action === 'remove') {
              args.push('--remove-schedule');
            } else {
              const freq = body.freq === 'weekly' ? 'weekly' : 'daily';
              const time = body.time && /^\d{2}:\d{2}$/.test(body.time) ? body.time : '23:00';
              const day = body.day && /^(MON|TUE|WED|THU|FRI|SAT|SUN)$/i.test(body.day) ? body.day.toUpperCase() : 'SUN';
              args.push('--install-schedule', '--freq', freq, '--time', time, '--day', day);
            }
            const result = await runProcess('python', args, root, false);
            sendJson(res, 200, { ...result, schedule: querySchedule() });
            return;
          }

          sendJson(res, 404, { error: 'Unknown dev endpoint' });
        } catch (err) {
          sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [react(), tailwindcss(), emitVersionJsonPlugin(), devRatingsPlugin()],
  build: {
    // The game catalog is a single ~850 KB JSON; keep it in its own long-cacheable chunk.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/src/data/') && id.endsWith('.json')) return 'catalog-data';
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) return 'react-vendor';
          if (id.includes('node_modules/lucide-react')) return 'icons';
          return undefined;
        },
      },
    },
  },
});
