import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const unquote = (value) => value.replace(/^(['"])(.*)\1$/, '$2');

// A deliberately small YAML subset for this repository. Reject unsupported
// shapes rather than silently skipping an action hidden in a flow map or alias.
function parseWorkflow(content, report) {
  const root = { line: 1, children: new Map() };
  const parents = [root];
  let blockIndent = null;
  for (const [index, raw] of content.split(/\r?\n/).entries()) {
    const line = index + 1;
    if (raw.includes('\t')) report(line, 'tabs are forbidden');
    const indent = raw.search(/\S/);
    if (indent < 0) continue;
    if (blockIndent !== null && indent > blockIndent) continue;
    blockIndent = null;
    const text = raw.replace(/(?:^|\s)#.*$/, '').trim();
    if (!text) continue;
    const depth = indent / 2;
    if (!Number.isInteger(depth) || depth >= parents.length) {
      report(line, 'invalid indentation (use two spaces per level)');
      continue;
    }
    parents.length = depth + 1;
    let parent = parents[depth];
    const item = text.startsWith('- ');
    if (parent.sequence !== undefined && parent.sequence !== item) {
      report(line, 'cannot mix list and mapping entries');
    }
    parent.sequence = item;
    const entry = item ? text.slice(2) : text;
    if (item) {
      const node = { line, children: new Map() };
      parent.children.set(parent.children.size, node);
      parents.push(node);
      parent = node;
      if (/^[\w./*'-]+$/.test(unquote(entry))) {
        node.value = unquote(entry);
        parents.pop();
        continue;
      }
    }
    const match = entry.match(/^([\w.-]+|'[\w.-]+'|"[\w.-]+"):(?: +(.+))?$/);
    if (!match) {
      report(line, 'expected a YAML mapping key or simple list entry');
      continue;
    }
    const key = unquote(match[1]);
    const scalar = match[2] ?? '';
    if (parent.children.has(key)) report(line, `duplicate key ${key}`);
    const node = { line, value: unquote(scalar), children: new Map() };
    parent.children.set(key, node);
    if (!scalar) parents.push(node);
    else if (/^[|>][+-]?$/.test(scalar)) {
      if (!['run', 'name', 'if'].includes(key)) report(line, 'use a single-line YAML value for this key');
      blockIndent = indent + (item ? 2 : 0);
    } else if (scalar === '{}' || (key === 'with' && /^\{\s*persist-credentials:\s*false\s*\}$/.test(scalar))) {
      if (scalar !== '{}') node.children.set('persist-credentials', { line, value: 'false', children: new Map() });
    } else if (/^[{&*!|>]/.test(scalar) || (scalar.startsWith('[') && !/^\[[^{}[\]]*\]$/.test(scalar))
      || (/^['"]/.test(scalar) && scalar.at(-1) !== scalar[0])) {
      report(line, 'unsupported or malformed YAML value (use block mappings)');
    }
  }
  return root;
}

export function lintWorkflowContent(filename, content) {
  const errors = [];
  const report = (line, message) => errors.push(`${filename}:${line}: ${message}`);
  const root = parseWorkflow(content, report);
  const top = root.children;
  for (const key of ['name', 'on', 'permissions', 'jobs']) {
    const field = top.get(key);
    if (!field || (!field.value && !field.children.size)) report(field?.line ?? 1, `missing top-level ${key}:`);
  }

  const on = top.get('on');
  const target = on && (on.children.has('pull_request_target')
    || /\bpull_request_target\b/.test(on.value)
    || [...on.children.values()].some((child) => child.value === 'pull_request_target'));
  if (target) {
    const concurrency = top.get('concurrency');
    const group = concurrency?.children.get('group') ?? concurrency;
    if (!/\$\{\{[^}]*\bgithub\.event\.pull_request\.number\b[^}]*\}\}/.test(group?.value ?? '')) {
      report(group?.line ?? on.line, 'pull_request_target concurrency group must use github.event.pull_request.number');
    }
  }

  const jobs = top.get('jobs');
  if (jobs && (!jobs.children.size || jobs.sequence)) report(jobs.line, 'jobs must be a mapping');
  for (const [id, job] of jobs?.children ?? []) {
    const timeout = job.children.get('timeout-minutes');
    if (!/^[1-9]\d*$/.test(timeout?.value ?? '')) {
      report(timeout?.line ?? job.line, `job ${id} needs a positive timeout-minutes`);
    }
    const steps = job.children.get('steps');
    if (!job.children.has('uses') && (!job.children.has('runs-on') || !steps?.sequence)) {
      report(job.line, `job ${id} needs runs-on and a steps list`);
    }
    for (const step of steps?.children.values() ?? []) {
      if (step.children.has('run') === step.children.has('uses')) {
        report(step.line, 'each step needs exactly one of run or uses');
      }
    }
  }

  function checkActions({ children }) {
    const uses = children.get('uses');
    if (uses) {
      if (!/^[\w.-]+\/[\w.-]+(?:\/[\w.-]+)*@[a-f\d]{40}$/i.test(uses.value)) {
        report(uses.line, 'uses must be pinned to a full 40-hex commit SHA');
      }
      if (/^actions\/checkout(?:@|\/|$)/i.test(uses.value)) {
        if (target) report(uses.line, 'pull_request_target must never use actions/checkout');
        if (children.get('with')?.children.get('persist-credentials')?.value !== 'false') {
          report(uses.line, 'actions/checkout requires persist-credentials: false in the same step');
        }
      }
    }
    for (const child of children.values()) checkActions(child);
  }
  checkActions(root);
  return errors;
}

export function lintWorkflowsDir(dir) {
  return readdirSync(dir).filter((name) => /\.ya?ml$/i.test(name)).sort().flatMap((name) => {
    const path = join(dir, name);
    return lintWorkflowContent(path, readFileSync(path, 'utf8'));
  });
}

if (import.meta.main) {
  const errors = lintWorkflowsDir('.github/workflows');
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Workflow lint passed.');
  }
}
