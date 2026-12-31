// Executable specification for the inline gates. The privileged workflow must
// never check out a PR or import this file from a contributor's branch.
export function shouldRunForEvent({ eventName, action, changes }) {
  if (eventName !== 'pull_request' && eventName !== 'pull_request_target') return false;
  if (action === 'edited') return changes?.base != null;
  return ['opened', 'reopened', 'synchronize', 'ready_for_review'].includes(action);
}

export function evaluateRcSource({ repository, baseRef, headRepo, headRef, isDraft }) {
  if (baseRef !== 'main') return { allowed: false, reason: 'Expected main as the target' };
  if (!repository || headRepo !== repository) return { allowed: false, reason: 'Expected the same repository' };
  if (headRef !== 'uat') return { allowed: false, reason: 'Expected uat as the source' };
  if (isDraft !== false) return { allowed: false, reason: 'Mark the draft ready for review' };
  return { allowed: true, reason: 'Ready release candidate' };
}

// The caller checks repository identity first. A draft notice alone cannot
// invalidate a previous App verdict, so keep the retry marker underneath it.
export function computeRetargetActions({ oldBaseRef, newBaseRef, headRef, isDraft }) {
  if (oldBaseRef === newBaseRef) return [];
  const reviewers = newBaseRef === 'uat' ? [['neon', 'Neon']]
    : newBaseRef === 'main' && headRef === 'uat' ? [['neon', 'Neon RC'], ['astra', 'Astra 6.3 RC']]
    : [];
  return reviewers.flatMap(([reviewer, label]) => {
    const context = `agent-review-queue/${reviewer}`;
    const actions = [{ context, description: 'Queued for retry' }];
    if (isDraft) actions.push({ context, description: `Draft PR: mark ready for clean-room ${label} review` });
    return actions;
  });
}
