import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error TS7016: Standalone ESM tool outside the TypeScript project.
import { planHousekeeping, runCli } from '../../scripts/housekeeping.mjs';

const mainWorktree = '/projects/root';
const currentWorktree = '/projects/active';
const tree = { path: '/projects/finished', branch: 'feature/done', status: '', merged: true };
const sha = 'a'.repeat(40);
const remote = { branch: 'feature/old', head: sha };

describe('housekeeping plan', () => {
  it('only selects clean, inactive, merged secondary trees and unoccupied remote features', () => {
    const detached = { ...tree, path: '/detached', branch: undefined, detached: true };
    const completed = { ...tree, path: '/review', branch: 't3/clean-room-review', completed: true, merged: false };
    const plan = planHousekeeping({
      currentWorktree, mainWorktree, activeBranches: ['feature/open'],
      worktrees: [
        { ...tree, path: mainWorktree }, { ...tree, path: currentWorktree },
        { ...tree, path: '/projects' }, { ...tree, path: '/main', branch: 'main' },
        { ...tree, path: '/uat', branch: 'uat' }, { ...tree, path: '/open', branch: 'feature/open' },
        { ...tree, path: '/modified', status: ' M AGENTS.md' },
        { ...tree, path: '/untracked', status: '?? Game-Concepts/\n' },
        { ...tree, path: '/ignored', status: '!! .env' },
        { ...tree, path: '/locked', locked: true }, { ...tree, path: '/unknown', status: undefined },
        { ...tree, path: '/unique', merged: false }, { ...detached, path: '/orphan', merged: false },
        { ...tree, path: '/active-review', branch: 't3/clean-room-just-started' },
        { ...tree, path: '/worker', branch: 't3/worker' },
        tree, detached, completed,
      ],
      mergedBranches: [remote, ...['main', 'uat', 'feature/open', 'feature/done', 'fix/unused']
        .map((branch) => ({ ...remote, branch }))],
    });
    expect(plan).toEqual({ worktrees: [tree, detached, completed], remoteBranches: [remote] });
  });

  it('protects a nested worktree and the directory containing it', () => {
    expect(planHousekeeping({
      mainWorktree, currentWorktree, mergedBranches: [],
      worktrees: [tree, { ...tree, path: tree.path + '/other', locked: true }],
    }).worktrees).toEqual([]);
  });
});

// All mutations are confined to this fake Git command log.
function fixture(statuses = ['']) {
  const record = (path: string, branch: string) =>
    `worktree ${path}\0HEAD ${sha}\0branch refs/heads/${branch}\0\0`;
  const path = '/finished with spaces';
  const git = vi.fn((...args: string[]) => {
    switch (args[0]) {
      case 'rev-parse': return `${currentWorktree}\n`;
      case 'worktree': return args[1] === 'remove' ? '' :
        record(mainWorktree, 'main') + record(currentWorktree, 'feature/current') + record(path, tree.branch);
      case '--no-optional-locks': return statuses.shift() ?? '';
      case 'branch': return `refs/remotes/origin/${remote.branch} ${sha}\n`;
      case 'merge-base':
      case 'push': return '';
      default: throw new Error(`Unexpected command ${args}`);
    }
  });
  const writes = () => git.mock.calls.filter(([command, action]) => command === 'push' || action === 'remove');
  return { git, path, writes };
}

describe('housekeeping CLI', () => {
  it.each([[], ['--remote']].map((args) => ({ args })))('defaults to a dry run with $args', ({ args }) => {
    const { git, path, writes } = fixture();
    expect(runCli(args, git)).toMatchObject({
      dryRun: true, worktrees: [{ path }], remoteBranches: args.length ? [remote] : [],
    });
    expect(writes()).toEqual([]);
  });

  it('requires --remote as well as --apply for a leased deletion', () => {
    const { git, path, writes } = fixture();
    runCli(['--apply'], git);
    expect(writes()).toEqual([['worktree', 'remove', '--', path]]);
    runCli(['--apply', '--remote', '--keep', tree.branch], git);
    expect(writes()[1]).toEqual(['push', `--force-with-lease=refs/heads/feature/old:${sha}`, 'origin', ':refs/heads/feature/old']);
  });

  it('rechecks the status and aborts if files appeared after planning', () => {
    const { git, writes } = fixture(['', '?? Game-Concepts/\n']);
    expect(() => runCli(['--apply', '--remote'], git)).toThrow(/Worktree changed/);
    expect(writes()).toEqual([]);
    expect(git.mock.calls.filter((args) => args.includes('status'))).toHaveLength(2);
  });
});
