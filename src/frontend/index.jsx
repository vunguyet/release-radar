import React, { useMemo, useState } from 'react';
import ForgeReconciler, {
  Button,
  Heading,
  Inline,
  Label,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Textfield,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';

// Mirrors the seeded Checkout 2.4.0 demo scenario: deductions sum to 63,
// so the score is 37/100 NO-GO with 7/15 done and 3 blocked issues.
const SAMPLE_ANALYSIS = {
  score: 37,
  recommendation: 'NO-GO',
  completionPercent: 47,
  counts: { total: 15, done: 7, open: 8, blockedIssues: 3 },
  breakdown: {
    blockers: { deduction: 30, cap: 30 },
    highPriorityOpen: { deduction: 15, cap: 20 },
    unassigned: { deduction: 9, cap: 15 },
    stale: { deduction: 0, cap: 15 },
    openLinkedDependencies: { deduction: 4, cap: 10 },
    incompleteWork: { deduction: 5, cap: 10 },
  },
  risks: [
    {
      key: 'REL-8',
      summary: 'Payment retry can double-charge on timeout',
      status: 'In Progress',
      assignee: 'Maya Chen',
      severity: 'critical',
      reasons: [{ message: 'Blocked by REL-16' }, { message: 'Highest priority and not done' }],
    },
    {
      key: 'REL-11',
      summary: 'Accessibility pass for payment form',
      status: 'In Review',
      assignee: 'Alex Rivera',
      severity: 'critical',
      reasons: [{ message: 'Blocked by REL-19' }, { message: 'High priority and not done' }],
    },
    {
      key: 'REL-9',
      summary: 'Migration rollback plan is not approved',
      status: 'To Do',
      assignee: null,
      severity: 'critical',
      reasons: [{ message: 'Open issue carries the blocker label' }, { message: 'No assignee' }],
    },
  ],
};

const CATEGORY_LABELS = {
  blockers: 'Blockers',
  highPriorityOpen: 'High-priority open',
  unassigned: 'Unassigned',
  stale: 'Stale',
  openLinkedDependencies: 'Open dependencies',
  incompleteWork: 'Incomplete work',
};

function scoreAppearance(score) {
  if (score >= 80) return 'success';
  if (score >= 60) return 'moved';
  return 'removed';
}

const App = () => {
  const context = useProductContext();
  const projectKey = context?.extension?.project?.key ?? '';
  const [fixVersion, setFixVersion] = useState('2.4.0');
  const [sprintNameOrId, setSprintNameOrId] = useState('');
  const [staleDays, setStaleDays] = useState('5');
  const [analysis, setAnalysis] = useState(SAMPLE_ANALYSIS);
  const [isSample, setIsSample] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [brief, setBrief] = useState('');

  const breakdown = useMemo(
    () => Object.entries(analysis?.breakdown ?? {}),
    [analysis],
  );

  const payload = () => ({
    projectKey,
    fixVersion: fixVersion.trim() || undefined,
    sprintNameOrId: sprintNameOrId.trim() || undefined,
    staleDays: Number(staleDays || 5),
  });

  const analyze = async () => {
    setLoading(true);
    setError(null);
    setBrief('');
    try {
      const result = await invoke('getReleaseRisksUi', payload());
      setAnalysis(result);
      setIsSample(false);
    } catch (invokeError) {
      setError(invokeError?.message ?? 'Release analysis failed. Check the project, version, and app permissions.');
    } finally {
      setLoading(false);
    }
  };

  const draftBrief = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await invoke('draftGoNoGoUi', payload());
      setAnalysis(result.analysis);
      setBrief(result.markdown);
      setIsSample(false);
    } catch (invokeError) {
      setError(invokeError?.message ?? 'Could not draft the go/no-go brief.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Heading as="h1">Release Radar</Heading>
        <Text>
          Ship or block, answered with evidence. Release Radar scores a fix version or sprint
          from blockers, priority, ownership, staleness, dependencies, and completion.
        </Text>
        {projectKey ? <Text>Project: {projectKey}</Text> : null}
      </Stack>

      {isSample ? (
        <SectionMessage appearance="information">
          <Text>
            Sample preview shown until you run an analysis. Enter a real fix version or sprint,
            then choose Analyze release.
          </Text>
        </SectionMessage>
      ) : null}

      {error ? (
        <SectionMessage appearance="error">
          <Text>{error}</Text>
        </SectionMessage>
      ) : null}

      <Stack space="space.150">
        <Label labelFor="fix-version">Fix version</Label>
        <Textfield
          id="fix-version"
          value={fixVersion}
          placeholder="2.4.0"
          onChange={(event) => setFixVersion(event.target.value)}
        />
        <Label labelFor="sprint">Sprint name or ID (optional alternative)</Label>
        <Textfield
          id="sprint"
          value={sprintNameOrId}
          placeholder="Checkout Sprint 14"
          onChange={(event) => setSprintNameOrId(event.target.value)}
        />
        <Label labelFor="stale-days">Stale threshold (days)</Label>
        <Textfield
          id="stale-days"
          value={staleDays}
          placeholder="5"
          onChange={(event) => setStaleDays(event.target.value)}
        />
        <Inline space="space.100">
          <Button appearance="primary" onClick={analyze} isDisabled={loading || !projectKey}>
            Analyze release
          </Button>
          <Button onClick={draftBrief} isDisabled={loading || !projectKey}>
            Draft go/no-go brief
          </Button>
          {loading ? <Spinner /> : null}
        </Inline>
      </Stack>

      <Stack space="space.150">
        <Inline space="space.150" alignBlock="center">
          <Heading as="h2">Readiness {analysis.score}/100</Heading>
          <Lozenge appearance={scoreAppearance(analysis.score)}>
            {analysis.recommendation}
          </Lozenge>
        </Inline>
        <Text>
          {analysis.counts.done}/{analysis.counts.total} issues done
          {' '}({analysis.completionPercent}%) · {analysis.counts.open} open ·{' '}
          {analysis.counts.blockedIssues} blocked
        </Text>
      </Stack>

      <Stack space="space.100">
        <Heading as="h3">Transparent deductions</Heading>
        {breakdown.map(([category, item]) => (
          <Inline key={category} space="space.100" spread="space-between">
            <Text>{CATEGORY_LABELS[category] ?? category}</Text>
            <Text>-{item.deduction} / {item.cap}</Text>
          </Inline>
        ))}
      </Stack>

      <Stack space="space.150">
        <Heading as="h3">Highest-impact risks</Heading>
        {analysis.risks.length === 0 ? (
          <Text>No ranked risks found in this release scope.</Text>
        ) : analysis.risks.slice(0, 10).map((risk) => (
          <Stack key={risk.key} space="space.050">
            <Inline space="space.100" alignBlock="center">
              <Lozenge>{String(risk.severity).toUpperCase()}</Lozenge>
              <Text>
                {risk.key} — {risk.summary}
              </Text>
            </Inline>
            <Text>
              {risk.status} · {risk.assignee ?? 'Unassigned'} ·{' '}
              {risk.reasons.map((reason) => reason.message).join('; ')}
              {risk.url ? ` · ${risk.url}` : ''}
            </Text>
          </Stack>
        ))}
      </Stack>

      {brief ? (
        <Stack space="space.100">
          <Heading as="h3">Go/no-go draft</Heading>
          <Text>{brief}</Text>
        </Stack>
      ) : null}
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
