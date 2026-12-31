import { execFileSync } from 'node:child_process';
import { isAbsolute, relative, sep } from 'node:path';
import { parseArgs } from 'node:util';

function contains(parent, path) {
  const child = relative(parent, path);
  return child !== '..' && !child.startsWith(`..${sep}`) && !isAbsolute(child);
}

// A missing status is unknown, never clean. A completed review can be
// squash-merged, so keep its local branch (and therefore its commits) intact.
export function planHousekeeping({ worktrees, mergedBranches, currentWorktree, mainWorktree, activeBranches = [] }) {
  const protectedBranches = new Set(['main', 'uat', ...activeBranches]);
  const candidates = worktrees.filter((tree) => {
    if (tree.bare || tree.locked || tree.prunable || tree.status !== '') return false;
    if (contains(tree.path, mainWorktree) || contains(tree.path, currentWorktree)) return false;
    if (worktrees.some((other) => other !== tree && contains(tree.path, other.path))) return false;
    if (protectedBranches.has(tree.branch)) return false;
    if (!tree.branch && !tree.detached) return false;
    // Fresh worker and dispatcher checkouts can point directly at a merged
    // tip while in use. Only explicitly completed review branches qualify.
    if (tree.branch?.startsWith('t3/')) return tree.completed === true && tree.branch.startsWith('t3/clean-room-');
    return tree.merged === true && !tree.branch?.startsWith('orchestrator/');
  });

  // Leave a checked-out feature's remote intact, even if this pass removes
  // the worktree. A later dry run can propose that branch independently.
  const checkedOut = new Set(worktrees.map((tree) => tree.branch));
  const remoteBranches = mergedBranches.filter(({ branch }) =>
    branch.startsWith('feature/') && !protectedBranches.has(branch) && !checkedOut.has(branch));
  return { worktrees: candidates, remoteBranches };
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

function listWorktrees(run) {
  // The first entry is always the primary worktree. NUL delimiters preserve
  // paths containing whitespace, newlines and quotes.
  return run('worktree', 'list', '--porcelain', '-z').split('\0\0').filter(Boolean).map((record) => {
    const fields = new Map(record.split('\0').map((line) => {
      const space = line.indexOf(' ');
      return space < 0 ? [line, true] : [line.slice(0, space), line.slice(space + 1)];
    }));
    return {
      path: fields.get('worktree'), head: fields.get('HEAD'),
      branch: fields.get('branch')?.replace(/^refs\/heads\//, ''),
      detached: fields.has('detached'), locked: fields.has('locked'),
      bare: fields.has('bare'), prunable: fields.has('prunable'),
    };
  });
}

function mergedInto(run, head, target) {
  try {
    run('merge-base', '--is-ancestor', head, `refs/remotes/origin/${target}`);
    return true;
  } catch (error) {
    if (error.status === 1) return false;
    throw error;
  }
}

function inspect(run, tree, completed) {
  if (tree.bare || tree.locked || tree.prunable || !tree.head) return;
  tree.merged = mergedInto(run, tree.head, 'uat') || mergedInto(run, tree.head, 'main');
  tree.completed = completed.includes(tree.branch);
  if (!tree.merged && !tree.completed) return;
  tree.status = run('--no-optional-locks', '-C', tree.path, 'status', '--porcelain',
    '--untracked-files=normal', '--ignore-submodules=none', '--ignored=matching');
}

function mergedFeatures(run) {
  const refs = run('branch', '-r', '--merged', 'refs/remotes/origin/uat', '--format=%(refname) %(objectname)', 'origin/feature/*');
  return refs.split('\n').filter(Boolean).map((line) => {
    const [ref, head] = line.split(' ');
    return { branch: ref.replace(/^refs\/remotes\/origin\//, ''), head };
  });
}

export function runCli(args, run = git) {
  const { values } = parseArgs({ args, options: {
    apply: { type: 'boolean', default: false },
    remote: { type: 'boolean', default: false },
    keep: { type: 'string', multiple: true, default: [] },
    'completed-review': { type: 'string', multiple: true, default: [] },
  } });
  const currentWorktree = run('rev-parse', '--show-toplevel').replace(/\n$/, '');
  function plan(onlyPath) {
    const worktrees = listWorktrees(run);
    const mainWorktree = worktrees[0].path;
    if (!worktrees.some((tree) => tree.path === currentWorktree)) throw new Error('Unknown current worktree');
    for (const tree of worktrees) {
      if (tree.path === currentWorktree || tree.path === mainWorktree || (onlyPath && tree.path !== onlyPath)) continue;
      inspect(run, tree, values['completed-review']);
    }
    return planHousekeeping({
      worktrees, mainWorktree, currentWorktree, activeBranches: values.keep,
      mergedBranches: values.remote && !onlyPath ? mergedFeatures(run) : [],
    });
  }
  const selected = plan();
  if (values.apply) {
    for (const { path, branch, head } of selected.worktrees) {
      const live = plan(path).worktrees.find((tree) => tree.path === path);
      if (!live || live.head !== head || live.branch !== branch) throw new Error(`Worktree changed: ${path}`);
      run('worktree', 'remove', '--', path);
    }
    for (const { branch, head } of selected.remoteBranches) {
      if (listWorktrees(run).some((tree) => tree.branch === branch) || !mergedInto(run, head, 'uat')) {
        throw new Error(`Branch changed: ${branch}`);
      }
      const ref = `refs/heads/${branch}`;
      run('push', `--force-with-lease=${ref}:${head}`, 'origin', `:${ref}`);
    }
  }
  return { dryRun: !values.apply, ...selected };
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(runCli(process.argv.slice(2)), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
