const CATEGORY_LABELS = {
  blockers: 'Unresolved blockers',
  highPriorityOpen: 'High-priority work still open',
  unassigned: 'Unassigned work',
  stale: 'Stale work',
  openLinkedDependencies: 'Open linked dependencies',
  incompleteWork: 'Incomplete work ratio',
};

function scopeLabel(analysis) {
  if (analysis.fixVersion) return `${analysis.projectKey} ${analysis.fixVersion}`;
  if (analysis.sprintNameOrId) return `${analysis.projectKey} sprint ${analysis.sprintNameOrId}`;
  return analysis.projectKey;
}

export function composeGoNoGoBrief(analysis, title) {
  const heading = title || `Release Radar go/no-go: ${scopeLabel(analysis)}`;
  const lines = [
    `# ${heading}`,
    '',
    `Recommendation: ${analysis.recommendation}`,
    `Readiness score: ${analysis.score}/100`,
    `Completion: ${analysis.counts.done}/${analysis.counts.total} issues done (${analysis.completionPercent}%)`,
    `Generated: ${analysis.generatedAt}`,
    '',
    '## Why',
  ];

  const deductions = Object.entries(analysis.breakdown)
    .filter(([, item]) => item.deduction > 0)
    .sort((a, b) => b[1].deduction - a[1].deduction);

  if (deductions.length === 0) {
    lines.push('- No deductions: no open blockers, stale work, unassigned work, or incomplete issues were found.');
  } else {
    for (const [category, item] of deductions) {
      lines.push(`- ${CATEGORY_LABELS[category]}: -${item.deduction} points (cap ${item.cap})`);
    }
  }

  lines.push('', '## Highest-impact risks');
  if (analysis.risks.length === 0) {
    lines.push('- No ranked risks found in the selected release scope.');
  } else {
    for (const risk of analysis.risks.slice(0, 10)) {
      const owner = risk.assignee ?? 'Unassigned';
      const reasons = risk.reasons.map((reason) => reason.message).join('; ');
      const link = risk.url ? ` (${risk.url})` : '';
      lines.push(`- [${risk.severity.toUpperCase()}] ${risk.key} — ${risk.summary} | ${risk.status} | ${owner} | ${reasons}${link}`);
    }
    if (analysis.omittedRiskCount > 0) {
      lines.push(`- ${analysis.omittedRiskCount} additional ranked risks omitted from this brief.`);
    }
  }

  lines.push('', '## Suggested next actions');
  if (analysis.counts.blockedIssues > 0) {
    lines.push(`- Resolve or explicitly waive ${analysis.counts.blockedIssues} blocked issue(s) before shipping.`);
  }
  if (analysis.counts.highPriorityOpen > 0) {
    lines.push(`- Confirm owners and ETAs for ${analysis.counts.highPriorityOpen} high-priority open issue(s).`);
  }
  if (analysis.counts.unassigned > 0) {
    lines.push(`- Assign ${analysis.counts.unassigned} unassigned issue(s) or remove them from the release scope.`);
  }
  if (analysis.counts.stale > 0) {
    lines.push(`- Refresh ${analysis.counts.stale} stale issue(s) with a current status update.`);
  }
  if (analysis.recommendation === 'GO') {
    lines.push('- Proceed with the normal release checklist and final smoke test.');
  } else if (analysis.recommendation === 'CONDITIONAL GO') {
    lines.push('- Ship only after the named conditions above are accepted by the release owner.');
  } else {
    lines.push('- Do not ship until the score and blocker evidence materially improve.');
  }

  lines.push(
    '',
    '## Scoring method',
    analysis.formula,
    `JQL: ${analysis.jql}`,
  );

  if (analysis.truncated) {
    lines.push('Warning: analysis was truncated at 500 issues; narrow the release scope before relying on this brief.');
  }

  return lines.join('\n');
}
