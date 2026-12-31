import { sign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir as userHome } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';

function numericId(value, field) {
  if (typeof value === 'string' && /^\d+$/.test(value)) return value;
  if (Number.isSafeInteger(value) && value >= 0) return String(value);
  throw new Error(`Expected a numeric GitHub App ${field}`);
}

export function validateRepository(repo) {
  if (typeof repo !== 'string' || !/^[\w-]+\/(?!\.{1,2}$)[\w.-]+$/.test(repo)) {
    throw new Error('Expected --repo owner/name');
  }
  return repo;
}

export function loadAppConfig({ configPath, env = process.env, homedir = userHome() } = {}) {
  const defaultPath = join(homedir, '.config', 'ai-game-jam-2027', 'reviewer-app.json');
  const explicitPath = configPath ?? (env.REVIEWER_APP_CONFIG || undefined);
  let config;
  try {
    config = JSON.parse(readFileSync(explicitPath ?? defaultPath, 'utf8'));
  } catch (error) {
    // JSON.parse diagnostics can include fragments of the credential file.
    if (error instanceof SyntaxError) throw new Error('Invalid GitHub App configuration JSON');
    if (error.code !== 'ENOENT' || explicitPath !== undefined) {
      throw new Error('Cannot read GitHub App configuration');
    }
    const fields = [
      'GITHUB_APP_ID', 'GITHUB_APP_INSTALLATION_ID', 'GITHUB_APP_PRIVATE_KEY_PATH', 'GITHUB_APP_REPOSITORY',
    ];
    if (fields.every((field) => env[field] === undefined)) return null;
    config = {};
  }
  if (!config || typeof config !== 'object' || Array.isArray(config)) {
    throw new Error('Expected a GitHub App configuration object');
  }

  const appId = numericId(env.GITHUB_APP_ID ?? config.appId, 'appId');
  const installationId = numericId(env.GITHUB_APP_INSTALLATION_ID ?? config.installationId, 'installationId');
  const privateKeyPath = env.GITHUB_APP_PRIVATE_KEY_PATH ?? config.privateKeyPath;
  if (typeof privateKeyPath !== 'string' || !privateKeyPath.trim()) {
    throw new Error('Expected a non-empty GitHub App privateKeyPath');
  }
  const repository = env.GITHUB_APP_REPOSITORY ?? config.repository;
  if (repository !== undefined) validateRepository(repository);
  return { appId, installationId, privateKeyPath, repository };
}

export function createAppJwt({ appId, privateKey, nowSec = Math.floor(Date.now() / 1000) }) {
  const encode = (data) => Buffer.from(JSON.stringify(data)).toString('base64url');
  const header = encode({ alg: 'RS256', typ: 'JWT' });
  const payload = encode({ iat: nowSec - 60, exp: nowSec + 540, iss: String(appId) });
  const input = `${header}.${payload}`;
  const signature = sign('RSA-SHA256', Buffer.from(input), privateKey);
  return `${input}.${signature.toString('base64url')}`;
}

export async function mintInstallationToken(config, { fetchImpl = fetch, repo, nowSec } = {}) {
  const installationId = numericId(config.installationId, 'installationId');
  const target = validateRepository(repo ?? config.repository);
  if (config.repository !== undefined && config.repository.toLowerCase() !== target.toLowerCase()) {
    throw new Error('Refusing to mint a GitHub App token for a different repository');
  }

  let jwt;
  try {
    const privateKey = config.privateKey ?? readFileSync(config.privateKeyPath);
    jwt = createAppJwt({ appId: config.appId, privateKey, nowSec });
  } catch {
    throw new Error('Cannot read or sign with the GitHub App private key');
  }

  const url = `https://api.github.com/app/installations/${installationId}/access_tokens`;
  const response = await fetchImpl(url, {
    method: 'POST',
    redirect: 'error',
    headers: {
      Authorization: `Bearer ${jwt}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ repositories: [target.split('/')[1]] }),
  });
  if (!response.ok) throw new Error(`GitHub App token request failed (HTTP ${response.status})`);

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Invalid GitHub App token response');
  }
  if (typeof data?.token !== 'string' || !data.token.trim()) {
    throw new Error('GitHub App token response missing a valid token');
  }
  if (data.repositories !== undefined) {
    const repositories = data.repositories;
    if (!Array.isArray(repositories) || repositories.length !== 1
      || typeof repositories[0]?.full_name !== 'string'
      || repositories[0].full_name.toLowerCase() !== target.toLowerCase()) {
      throw new Error('GitHub App token response has unexpected repository scope');
    }
  }
  return {
    token: data.token,
    expiresAt: data.expires_at,
    permissions: data.permissions,
    repositories: data.repositories,
  };
}

if (import.meta.main) {
  try {
    const [, , command, ...args] = process.argv;
    if (command !== 'check' && command !== 'token') throw new Error('Expected subcommand check or token');
    const { values } = parseArgs({
      args,
      options: { config: { type: 'string' }, repo: { type: 'string' } },
    });
    const config = loadAppConfig({ configPath: values.config });
    if (!config) throw new Error('GitHub reviewer App is not configured');
    const { token, expiresAt, permissions, repositories } = await mintInstallationToken(config, { repo: values.repo });
    if (command === 'token') {
      process.stdout.write(token);
    } else {
      const { appId, installationId } = config;
      console.log(JSON.stringify({
        appId, installationId, expiresAt, permissions,
        repositories: repositories?.map((repo) => repo.full_name) ?? [],
      }));
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
