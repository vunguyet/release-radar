const DAY_MS = 24 * 60 * 60 * 1000;

export const SCORE_CAPS = Object.freeze({
  blockers: 30,
  highPriorityOpen: 20,
  unassigned: 15,
  stale: 15,
  openLinkedDependencies: 10,
  incompleteWork: 10,
});

const DONE_CATEGORIES = new Set(['done']);
const DONE_NAMES = new Set(['done', 'resolved', 'closed', 'complete', 'completed']);
const HIGH_PRIORITIES = new Set(['highest', 'high', 'critical', 'blocker', 'p0', 'p1']);

function asDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isDone(issue) {
  const category = String(issue.statusCategory ?? '').trim().toLowerCase();
  const status = String(issue.status ?? '').trim().toLowerCase();
  return DONE_CATEGORIES.has(category) || DONE_NAMES.has(status);
}

function isHighPriority(issue) {
  return HIGH_PRIORITIES.has(String(issue.priority ?? '').trim().toLowerCase());
}

function hasBlockerLabel(issue) {
  return (issue.labels ?? []).some((label) => String(label).toLowerCase() === 'blocker');
}

function openBlockers(issue) {
  return (issue.blockedBy ?? []).filter((linked) => !isDone(linked));
}

function openDependencies(issue) {
  return (issue.dependsOn ?? []).filter((linked) => !isDone(linked));
}

function severityFor(reasons) {
  if (reasons.some((reason) => reason.code === 'blocked-by-open-issue' || reason.code === 'blocker-label')) {
    return 'critical';
  }
  if (reasons.some((reason) => reason.code === 'high-priority-open' || reason.code === 'severely-stale')) {
    return 'high';
  }
  if (reasons.some((reason) => reason.code === 'unassigned' || reason.code === 'open-dependency')) {
    return 'medium';
  }
  return 'low';
}

function recommendationFor(score, blockerCount) {
  if (score >= 80 && blockerCount === 0) return 'GO';
  if (score >= 60 && blockerCount <= 2) return 'CONDITIONAL GO';
  return 'NO-GO';
}

/**
 * Deterministic release scoring.
 *
 * Input issues are normalized objects:
 * {
 *   key, summary, status, statusCategory, priority, assignee, updatedAt,
 *   labels, blockedBy: [{key, summary, status, statusCategory}],
 *   dependsOn: [{key, summary, status, statusCategory}], url
 * }
 *
 * Deductions are capped by category so one noisy signal cannot hide all others:
 * blockers 30, high-priority open 20, unassigned 15, stale 15,
 * open linked dependencies 10, incomplete-work ratio 10.
 */
export function assessRelease(issues, options = {}) {
  const now = asDate(options.now) ?? new Date();
  const staleDays = Number.isFinite(options.staleDays) && options.staleDays >= 0
    ? options.staleDays
    : 5;
  const normalized = Array.isArray(issues) ? issues : [];

  const rawDeductions = {
    blockers: 0,
    highPriorityOpen: 0,
    unassigned: 0,
    stale: 0,
    openLinkedDependencies: 0,
    incompleteWork: 0,
  };
  const counts = {
    total: normalized.length,
    done: 0,
    open: 0,
    blockedIssues: 0,
    blockerLinks: 0,
    highPriorityOpen: 0,
    unassigned: 0,
    stale: 0,
    severelyStale: 0,
    openLinkedDependencies: 0,
  };
  const risks = [];

  for (const issue of normalized) {
    if (isDone(issue)) {
      counts.done += 1;
      continue;
    }

    counts.open += 1;
    const reasons = [];
    let issueDeduction = 0;

    const blockers = openBlockers(issue);
    if (blockers.length > 0) {
      counts.blockedIssues += 1;
      counts.blockerLinks += blockers.length;
      const deduction = Math.min(20, blockers.length * 10);
      rawDeductions.blockers += deduction;
      issueDeduction += deduction;
      reasons.push({
        code: 'blocked-by-open-issue',
        message: `Blocked by ${blockers.map((item) => item.key).join(', ')}`,
        linkedIssues: blockers,
      });
    } else if (hasBlockerLabel(issue)) {
      counts.blockedIssues += 1;
      rawDeductions.blockers += 10;
      issueDeduction += 10;
      reasons.push({
        code: 'blocker-label',
        message: 'Open issue carries the blocker label',
        linkedIssues: [],
      });
    }

    if (isHighPriority(issue)) {
      counts.highPriorityOpen += 1;
      rawDeductions.highPriorityOpen += 5;
      issueDeduction += 5;
      reasons.push({
        code: 'high-priority-open',
        message: `${issue.priority} priority and not done`,
      });
    }

    if (!issue.assignee) {
      counts.unassigned += 1;
      rawDeductions.unassigned += 3;
      issueDeduction += 3;
      reasons.push({
        code: 'unassigned',
        message: 'No assignee',
      });
    }

    const updatedAt = asDate(issue.updatedAt);
    const ageDays = updatedAt ? Math.floor((now.getTime() - updatedAt.getTime()) / DAY_MS) : null;
    if (ageDays !== null && ageDays > staleDays) {
      const severe = ageDays > Math.max(staleDays * 2, staleDays + 7);
      counts.stale += 1;
      if (severe) counts.severelyStale += 1;
      const deduction = severe ? 5 : 3;
      rawDeductions.stale += deduction;
      issueDeduction += deduction;
      reasons.push({
        code: severe ? 'severely-stale' : 'stale',
        message: `Not updated for ${ageDays} days`,
        ageDays,
      });
    }

    const dependencies = openDependencies(issue);
    if (dependencies.length > 0) {
      counts.openLinkedDependencies += dependencies.length;
      const deduction = Math.min(6, dependencies.length * 2);
      rawDeductions.openLinkedDependencies += deduction;
      issueDeduction += deduction;
      reasons.push({
        code: 'open-dependency',
        message: `Depends on open ${dependencies.map((item) => item.key).join(', ')}`,
        linkedIssues: dependencies,
      });
    }

    if (reasons.length > 0) {
      risks.push({
        key: issue.key,
        summary: issue.summary ?? '',
        status: issue.status ?? 'Unknown',
        priority: issue.priority ?? 'None',
        assignee: issue.assignee ?? null,
        updatedAt: issue.updatedAt ?? null,
        url: issue.url ?? null,
        severity: severityFor(reasons),
        deduction: issueDeduction,
        reasons,
      });
    }
  }

  if (counts.total > 0) {
    rawDeductions.incompleteWork = Math.round((counts.open / counts.total) * SCORE_CAPS.incompleteWork);
  }

  const breakdown = Object.fromEntries(
    Object.entries(rawDeductions).map(([category, value]) => [
      category,
      {
        deduction: Math.min(SCORE_CAPS[category], value),
        cap: SCORE_CAPS[category],
        rawDeduction: value,
      },
    ]),
  );
  const totalDeduction = Object.values(breakdown).reduce((sum, item) => sum + item.deduction, 0);
  const score = Math.max(0, Math.min(100, 100 - totalDeduction));

  const severityRank = { critical: 0, high: 1, medium: 2, low: 3 };
  risks.sort((a, b) => (
    severityRank[a.severity] - severityRank[b.severity]
    || b.deduction - a.deduction
    || String(a.key).localeCompare(String(b.key))
  ));

  return {
    score,
    recommendation: recommendationFor(score, counts.blockedIssues),
    generatedAt: now.toISOString(),
    staleDays,
    counts,
    completionPercent: counts.total === 0 ? 100 : Math.round((counts.done / counts.total) * 100),
    breakdown,
    totalDeduction,
    risks,
    formula: '100 - capped deductions (blockers 30, high-priority open 20, unassigned 15, stale 15, open dependencies 10, incomplete work 10)',
  };
}
