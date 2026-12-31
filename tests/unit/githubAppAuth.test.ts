import { generateKeyPairSync, verify } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error TS7016: The standalone Node CLI is plain ESM outside the TypeScript project.
import * as auth from '../../scripts/github-app-auth.mjs';

const { createAppJwt, loadAppConfig, mintInstallationToken } = auth;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const nowSec = 1_800_000_000;
const config = { appId: '123', installationId: '456', repository: 'example/project' };

describe('createAppJwt', () => {
  it('signs the backdated, short-lived claims with RS256', () => {
    const jwt = createAppJwt({ appId: 123, privateKey, nowSec });
    const [header, payload, signature] = jwt.split('.');
    expect(JSON.parse(Buffer.from(header, 'base64url').toString())).toEqual({ alg: 'RS256', typ: 'JWT' });
    expect(JSON.parse(Buffer.from(payload, 'base64url').toString())).toEqual({
      iat: nowSec - 60, exp: nowSec + 540, iss: '123',
    });
    expect(verify('RSA-SHA256', Buffer.from(`${header}.${payload}`), publicKey, Buffer.from(signature, 'base64url')))
      .toBe(true);
  });
});

describe('loadAppConfig', () => {
  let homedir: string;
  let configPath: string;
  const fileConfig = { ...config, privateKeyPath: '/example/key.pem' };
  const env = {
    GITHUB_APP_ID: '987', GITHUB_APP_INSTALLATION_ID: '654',
    GITHUB_APP_PRIVATE_KEY_PATH: '/other/key.pem', GITHUB_APP_REPOSITORY: 'other/repo',
  };

  beforeEach(() => {
    homedir = mkdtempSync(join(tmpdir(), 'app-auth-'));
    configPath = join(homedir, '.config', 'ai-game-jam-2027', 'reviewer-app.json');
    mkdirSync(join(homedir, '.config', 'ai-game-jam-2027'), { recursive: true });
  });
  afterEach(() => rmSync(homedir, { recursive: true, force: true }));

  it('returns null without a file or environment configuration', () => {
    expect(loadAppConfig({ homedir, env: {} })).toBeNull();
  });

  it.each([{}, env])('rejects missing explicit files with credentials %j', (credentials) => {
    const error = /^Cannot read GitHub App configuration$/;
    expect(() => loadAppConfig({ configPath, env: credentials })).toThrow(error);
    expect(() => loadAppConfig({ env: { ...credentials, REVIEWER_APP_CONFIG: configPath } })).toThrow(error);
  });

  it('loads the default JSON file and normalizes numeric IDs', () => {
    writeFileSync(configPath, JSON.stringify({ ...fileConfig, appId: 123 }));
    expect(loadAppConfig({ homedir, env: {} })).toEqual(fileConfig);
  });

  it('accepts environment-only credentials and overrides file values', () => {
    const expected = { appId: '987', installationId: '654', privateKeyPath: '/other/key.pem', repository: 'other/repo' };
    expect(loadAppConfig({ homedir, env })).toEqual(expected);
    writeFileSync(configPath, JSON.stringify(fileConfig));
    expect(loadAppConfig({ configPath, env })).toEqual(expected);
    expect(loadAppConfig({ env: { REVIEWER_APP_CONFIG: configPath, GITHUB_APP_ID: '987' } }))
      .toEqual({ ...fileConfig, appId: '987' });
  });

  it('rejects partial environment settings and malformed files without quoting the contents', () => {
    expect(() => loadAppConfig({ homedir, env: { GITHUB_APP_ID: '123' } })).toThrow(/installationId/);
    writeFileSync(configPath, 'malformed input');
    expect(() => loadAppConfig({ homedir, env: {} })).toThrow(/^Invalid GitHub App configuration JSON$/);
  });

  it.each([
    { appId: '' }, { appId: 'abc' }, { installationId: 1.5 }, { installationId: ['123'] },
    { privateKeyPath: '  ' }, { repository: 'missing-owner' },
  ])('rejects invalid fields %j', (invalid) => {
    writeFileSync(configPath, JSON.stringify({ ...fileConfig, ...invalid }));
    expect(() => loadAppConfig({ homedir, env: {} })).toThrow();
  });
});

describe('mintInstallationToken', () => {
  const credentials = { ...config, privateKey };
  const response = {
    token: 'mock', expires_at: '2027-01-01T00:00:00Z', permissions: { statuses: 'write' },
    repositories: [{ full_name: config.repository }],
  };

  it.each([undefined, 'EXAMPLE/project'])('scopes the signed request to the target (%s)', async (repo) => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json(response));
    const result = await mintInstallationToken(credentials, { fetchImpl, repo, nowSec });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.github.com/app/installations/456/access_tokens');
    expect(init?.method).toBe('POST');
    expect(init?.headers).toEqual({
      Authorization: `Bearer ${createAppJwt({ ...credentials, nowSec })}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    });
    expect(JSON.parse(String(init?.body))).toEqual({ repositories: ['project'] });
    expect(result).toEqual({
      token: response.token, expiresAt: response.expires_at,
      permissions: response.permissions, repositories: response.repositories,
    });
  });

  it('rejects a missing repository before accessing the key or making a request', async () => {
    const fetchImpl = vi.fn();
    const readKey = vi.fn(() => privateKey);
    const unscoped = { appId: '123', installationId: '456', get privateKey() { return readKey(); } };
    await expect(mintInstallationToken(unscoped, { fetchImpl })).rejects.toThrow(/^Expected --repo owner\/name$/);
    expect(readKey).not.toHaveBeenCalled();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('scopes the request to the supplied repo when the config omits it', async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json(response));
    await mintInstallationToken({ appId: '123', installationId: '456', privateKey }, {
      fetchImpl, repo: 'example/project', nowSec,
    });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body))).toEqual({ repositories: ['project'] });
  });

  it('refuses a mismatched owner before reading a key or making a request', async () => {
    const fetchImpl = vi.fn();
    await expect(mintInstallationToken(config, { fetchImpl, repo: 'other/project' })).rejects.toThrow(/repository/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reports only the HTTP status even if the server echoes the authorization header', async () => {
    const fetchImpl = async (_url: string, init: RequestInit) =>
      new Response(new Headers(init.headers).get('Authorization'), { status: 403 });
    await expect(mintInstallationToken(credentials, { fetchImpl }))
      .rejects.toThrow(/^GitHub App token request failed \(HTTP 403\)$/);
  });

  it('rejects an empty token instead of letting gh use a stored login', async () => {
    const fetchImpl = async () => Response.json({ token: '' });
    await expect(mintInstallationToken(credentials, { fetchImpl })).rejects.toThrow(/valid token/);
  });

  it('accepts a response that omits the optional repository list', async () => {
    const fetchImpl = async () => Response.json({ token: 'mock' });
    await expect(mintInstallationToken(credentials, { fetchImpl })).resolves.toMatchObject({ token: 'mock' });
  });

  it.each([
    { repositories: null }, { repositories: {} }, { repositories: [] }, { repositories: [null] },
    { repositories: [{ full_name: 123 }] }, { repositories: [{ name: 'project' }] },
    { repositories: [{ full_name: 'other/project' }] },
    { repositories: [{ full_name: 'example/other' }] },
    { repositories: [...response.repositories, { full_name: 'example/other' }] },
    { repositories: [...response.repositories, ...response.repositories] },
  ])('rejects unexpected installation scope %j', async ({ repositories }) => {
    const fetchImpl = async () => Response.json({ ...response, repositories });
    await expect(mintInstallationToken(credentials, { fetchImpl })).rejects.toThrow(/unexpected repository scope/);
  });
});
