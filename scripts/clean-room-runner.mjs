import { spawn } from 'node:child_process';
import { lstatSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { parseArgs } from 'node:util';

// Run under a credential-free OS account or in a disposable container. A
// fresh environment cannot isolate files or processes accessible to that UID.
export function buildScrubbedEnv(baseEnv, tempHome) {
  if (!isAbsolute(tempHome)) throw new Error('Expected an absolute temporary home');
  const config = join(tempHome, '.config');
  const gh = join(config, 'gh');
  const exists = (path) => lstatSync(path, { throwIfNoEntry: false });
  const credentialPaths = [
    gh, join(config, 'ai-game-jam-2027'), join(config, 'git', 'credentials'),
    ...['.git-credentials', '.netrc', '.npmrc', '.ssh', '.aws'].map((name) => join(tempHome, name)),
  ];
  if (exists(tempHome)?.isSymbolicLink() || exists(config)?.isSymbolicLink() || credentialPaths.some(exists)) {
    throw new Error('Refusing to run with credentials or linked configuration in the temporary home');
  }

  // Allowlist only. In particular, do not inherit token, agent socket, proxy,
  // credential helper, language preload or package manager configuration.
  const env = {};
  for (const key of ['PATH', 'SystemRoot', 'LANG', 'LC_ALL', 'TZ', 'TERM', 'CI', 'PLAYWRIGHT_BROWSERS_PATH']) {
    if (baseEnv[key] !== undefined) env[key] = baseEnv[key];
  }
  return {
    ...env,
    HOME: tempHome, USERPROFILE: tempHome, XDG_CONFIG_HOME: config, GH_CONFIG_DIR: gh,
    TMPDIR: tempHome, TEMP: tempHome, TMP: tempHome,
    GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
  };
}

export async function runUntrustedCheck(command, args, { cwd = process.cwd(), timeoutMs = 600_000 } = {}) {
  if (!command) throw new Error('Expected a command to run');
  if (!Number.isInteger(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2_147_483_647) {
    throw new Error('Expected a positive --timeout-ms within the Node timer range');
  }
  const home = mkdtempSync(join(tmpdir(), 'clean-room-'));
  try {
    const env = buildScrubbedEnv(process.env, home);
    const group = process.platform !== 'win32';
    const child = spawn(command, args, { cwd, env, detached: group, stdio: ['ignore', 'inherit', 'inherit'] });
    // npm launches descendants. On POSIX stop the whole group, including
    // background jobs left behind when the main command exits.
    function stop() {
      if (!child.pid) return;
      if (!group) return child.kill('SIGKILL');
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    }
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      stop();
    }, timeoutMs);
    try {
      const code = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('exit', (code, signal) => {
          if (timedOut) reject(new Error(`Check timed out after ${timeoutMs} ms`));
          else if (signal) reject(new Error(`Check terminated by ${signal}`));
          else resolve(code);
        });
      });
      return code;
    } finally {
      clearTimeout(timer);
      if (group) stop();
    }
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  try {
    const { values, positionals } = parseArgs({
      options: { cwd: { type: 'string' }, 'timeout-ms': { type: 'string' } }, allowPositionals: true,
    });
    const [command, ...args] = positionals;
    process.exitCode = await runUntrustedCheck(command, args, {
      cwd: values.cwd,
      timeoutMs: values['timeout-ms'] === undefined ? undefined : Number(values['timeout-ms']),
    });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
