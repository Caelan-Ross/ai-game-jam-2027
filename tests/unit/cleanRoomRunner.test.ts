import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error TS7016: The standalone Node CLI is plain ESM outside the TypeScript project.
import { buildScrubbedEnv, runUntrustedCheck } from '../../scripts/clean-room-runner.mjs';

const sensitive = [
  'GH_TOKEN', 'GITHUB_TOKEN', 'GH_ENTERPRISE_TOKEN', 'REVIEWER_GH_TOKEN', 'REVIEWER_APP_CONFIG',
  'GITHUB_APP_ID', 'GITHUB_APP_INSTALLATION_ID', 'GITHUB_APP_REPOSITORY', 'GITHUB_APP_PRIVATE_KEY_PATH',
  'NPM_TOKEN', 'NODE_AUTH_TOKEN', 'NPM_CONFIG_USERCONFIG', 'npm_config_userconfig',
  'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_PROFILE', 'SSH_AUTH_SOCK', 'SSH_AGENT_PID',
  'GIT_CONFIG_GLOBAL', 'GIT_ASKPASS', 'GOOGLE_APPLICATION_CREDENTIALS', 'AZURE_CLIENT_SECRET',
  'HTTP_PROXY', 'NODE_OPTIONS', 'NODE_PATH', 'LD_PRELOAD', 'BASH_ENV', 'UNRECOGNIZED_SECRET', 'UNRELATED',
];
const secrets = Object.fromEntries(sensitive.map((key) => [key, 'synthetic-value']));
const runner = 'scripts/clean-room-runner.mjs';
let dir: string;

beforeEach(() => { dir = mkdtempSync(join(tmpdir(), 'runner-test-')); });
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(dir, { recursive: true, force: true });
});

describe('buildScrubbedEnv', () => {
  it('only carries selected settings and replaces home, config and temporary locations', () => {
    const base = {
      ...secrets, PATH: '/usr/bin', CI: 'true', LANG: 'en_CA.UTF-8', HOME: '/original',
      USERPROFILE: '/original', GH_CONFIG_DIR: '/original/gh', XDG_CONFIG_HOME: '/original/config', TMPDIR: '/original',
    };
    const env = buildScrubbedEnv(base, dir);
    expect(env).toEqual({
      PATH: base.PATH, CI: base.CI, LANG: base.LANG, HOME: dir, USERPROFILE: dir,
      XDG_CONFIG_HOME: join(dir, '.config'), GH_CONFIG_DIR: join(dir, '.config', 'gh'),
      TMPDIR: dir, TEMP: dir, TMP: dir, GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0',
    });
    expect(base.HOME).toBe('/original');
  });

  it.each(['.config/ai-game-jam-2027/reviewer-app.json', '.config/gh/hosts.yml', '.npmrc', '.ssh/id_ed25519'])(
    'refuses a home containing %s before starting a child', (relative) => {
      const file = join(dir, relative);
      mkdirSync(join(file, '..'), { recursive: true });
      writeFileSync(file, 'synthetic-value');
      expect(() => buildScrubbedEnv({}, dir)).toThrow(/Refusing to run/);
    },
  );

  it('refuses linked configuration even when its target is missing', () => {
    symlinkSync(join(dir, 'absent'), join(dir, '.config'), 'dir');
    expect(() => buildScrubbedEnv({}, dir)).toThrow(/Refusing to run/);
  });
});

describe('runUntrustedCheck', () => {
  it('runs the CLI and a real child with isolated credentials, literal arguments and a disposable home', () => {
    const parent = join(dir, 'parent');
    const cwd = join(dir, 'checkout');
    const config = join(parent, '.config');
    mkdirSync(cwd);
    for (const subdir of ['gh', 'ai-game-jam-2027']) {
      mkdirSync(join(config, subdir), { recursive: true });
      writeFileSync(join(config, subdir, 'test'), 'synthetic-value');
    }
    const script = `
      const { existsSync } = require('node:fs');
      const { join } = require('node:path');
      const { env } = process;
      console.log(JSON.stringify({
        home: require('node:os').homedir(), config: env.XDG_CONFIG_HOME, gh: env.GH_CONFIG_DIR,
        visible: existsSync(env.GH_CONFIG_DIR) || existsSync(join(env.XDG_CONFIG_HOME, 'ai-game-jam-2027')),
        keys: Object.keys(env), cwd: process.cwd(), arg: process.argv[1]
      }));
    `;
    const arg = 'one argument && echo unexpected';
    const run = () => {
      const result = spawnSync(process.execPath, [runner, '--cwd', cwd, '--', process.execPath, '-e', script, arg], {
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH, HOME: parent, XDG_CONFIG_HOME: config, GH_CONFIG_DIR: join(config, 'gh'),
          GH_TOKEN: 'synthetic', GITHUB_APP_ID: 'synthetic', SSH_AUTH_SOCK: 'synthetic', UNRECOGNIZED_SECRET: 'synthetic',
        },
      });
      expect(result.stderr).toBe('');
      expect(result.status).toBe(0);
      const child = JSON.parse(result.stdout);
      expect(child.home).not.toBe(parent);
      expect(child.config).toBe(join(child.home, '.config'));
      expect(child.gh).toBe(join(child.config, 'gh'));
      expect(child.visible).toBe(false);
      expect(child.cwd).toBe(cwd);
      expect(child.arg).toBe(arg);
      expect(child.keys.filter((key: string) => sensitive.includes(key))).toEqual([]);
      expect(existsSync(child.home)).toBe(false);
      return child.home;
    };
    expect(run()).not.toBe(run());
    expect(existsSync(join(config, 'gh', 'test'))).toBe(true);
  });

  it('propagates a failing command exit code', () => {
    const result = spawnSync(process.execPath, [runner, '--', process.execPath, '-e', 'process.exit(17)']);
    expect(result.status).toBe(17);
  });

  it('cleans up after spawn failure, timeout and success', async () => {
    vi.stubEnv('TMPDIR', dir);
    await expect(runUntrustedCheck(join(dir, 'missing'), [], { cwd: dir })).rejects.toThrow(/ENOENT/);
    await expect(runUntrustedCheck(process.execPath, ['-e', 'setTimeout(() => {}, 10000)'],
      { cwd: dir, timeoutMs: 100 })).rejects.toThrow(/timed out/);
    await expect(runUntrustedCheck(process.execPath, ['-e', 'process.exit(0)'], { cwd: dir })).resolves.toBe(0);
    expect(readdirSync(dir)).toEqual([]);
  });

  it.each([0, -1, NaN, 0.5, 2 ** 31])('rejects invalid timeouts (%s)', async (timeoutMs) => {
    await expect(runUntrustedCheck('invalid', [], { timeoutMs })).rejects.toThrow(/timeout-ms/);
  });
});
