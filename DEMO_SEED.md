# Release Radar — demo seed plan and video outline

Goal: create a believable checkout release that is visibly **not ready**, then show Release Radar turning scattered Jira/Confluence evidence into a decision in under five minutes.

## Demo site objects

### Jira project

- Project name: `Release Radar Demo`
- Project key: `REL` if available; otherwise use the generated key and update every example below.
- Project type: Software / Kanban or Scrum. Kanban is enough; fix version is the primary scope.
- Fix version: `2.4.0`
- Release name in narrative: `Checkout 2.4.0`
- Optional sprint: `Checkout Sprint 14` containing the same 15 issues, if the demo site project supports sprints without extra setup.

### People

Use demo-site users if available. If only one real user exists, keep assignee names in comments/descriptions but assign a subset to the available user and leave the planned unassigned issues unassigned. Do not invent accounts.

Suggested display roles:

- Maya Chen — payments engineer
- Alex Rivera — platform engineer
- Priya Nair — QA lead
- Sam Ortiz — product manager

## Exact issue seed

Create these 15 issues in fix version `2.4.0`. Keys will differ on the real site; preserve summaries, statuses, priorities, assignees, labels, links, and relative staleness.

| # | Summary | Status | Priority | Assignee | Labels | Links / notes | Intended signal |
|---:|---|---|---|---|---|---|---|
| 1 | Add idempotency key to payment authorization | Done | High | Maya | payments | Completed 2 days ago | Done |
| 2 | Retry failed webhook delivery with backoff | Done | Medium | Alex | webhooks | Completed 2 days ago | Done |
| 3 | Update checkout error copy for declined cards | Done | Low | Sam | ux | Completed 1 day ago | Done |
| 4 | Add payment success analytics event | Done | Medium | Priya | analytics | Completed 1 day ago | Done |
| 5 | Rotate sandbox payment credentials | Done | Medium | Alex | security | Completed 3 days ago | Done |
| 6 | Add regression tests for saved cards | Done | High | Priya | qa | Completed 1 day ago | Done |
| 7 | Document checkout feature-flag rollout | Done | Low | Sam | docs | Completed 2 days ago | Done |
| 8 | Payment retry can double-charge on timeout | In Progress | Highest | Maya | payments, risk | Blocked by issue 16 below; comment explains timeout ambiguity | Critical blocker |
| 9 | Migration rollback plan is not approved | To Do | High | Unassigned | blocker, database | No update for 8 days; decision page exists but approval missing | Critical blocker |
| 10 | Checkout analytics events for new funnel | In Progress | Medium | Unassigned | analytics | Depends on issues 17 and 18; no update for 6 days | Unassigned + stale + dependencies |
| 11 | Accessibility pass for payment form | In Review | High | Alex | accessibility | Blocked by issue 19; no update for 2 days | High + blocker |
| 12 | Draft customer release notes | To Do | Low | Sam | docs | Updated today | Ordinary open work |
| 13 | Remove legacy checkout feature flags | In Review | Medium | Maya | cleanup | No update for 9 days | Stale |
| 14 | Load-test checkout at peak traffic | To Do | Medium | Unassigned | performance | Updated 3 days ago | Unassigned |
| 15 | Update support runbook for payment retries | In Progress | Low | Alex | support | Updated 4 days ago | Ordinary open work |

### Supporting linked issues outside the fix version

Create these outside `2.4.0` so they explain blockers without changing the 15-issue completion denominator:

| # | Summary | Status | Priority | Assignee | Relationship |
|---:|---|---|---|---|---|
| 16 | Confirm idempotency-key contract with payment provider | In Review | Highest | Maya | Blocks issue 8 |
| 17 | Finalize checkout event schema | To Do | Medium | Priya | Issue 10 depends on this |
| 18 | Map checkout events in warehouse | In Progress | Medium | Alex | Issue 10 depends on this |
| 19 | Publish accessible design tokens for form errors | To Do | High | Sam | Blocks issue 11 |

If Jira link types differ, use **Blocks** for 16→8 and 19→11. For dependencies, use the available **Depends** link type if present; otherwise use **Relates** and note that dependency scoring needs the Depends type or a label fallback before recording.

### Staleness handling

Jira `updated` timestamps cannot be backdated through the normal UI. Seed the site as early as possible and avoid touching issues 9, 10, and 13 after creation. If recording before they naturally cross the 5-day threshold:

- Run the demo with `staleDays: 0` or `1`, explicitly saying the threshold is configurable; or
- Add comments that state the last real-world update date, but do not claim the score used those dates if Jira's `updated` field is newer.

Preferred path: seed on 15/12, record on 20/12. Issues untouched since seeding will be about 5 days old; set threshold to 3 or 4 days for the recording if needed.

## Comments to add

### Issue 8 — Payment retry can double-charge on timeout

1. Maya, latest: “Provider timeout leaves authorization state ambiguous. Retrying without the idempotency contract can create a second charge.”
2. Priya: “QA reproduced the duplicate authorization in sandbox when the first response times out after provider commit.”
3. Sam: “Do not ship retry behavior until issue 16 is approved or we disable automatic retry behind the flag.”

### Issue 9 — Migration rollback plan is not approved

1. Alex: “Rollback script exists, but database owner has not approved the data-loss window.”
2. Sam: “Decision page is drafted; approval is still missing from platform and support.”

### Issue 11 — Accessibility pass for payment form

1. Alex: “Keyboard flow passes. Error text contrast is waiting on the new design tokens.”
2. Priya: “Screen-reader labels are verified; visual contrast is the remaining gate.”

## Confluence seed

Space: `ENG` / Engineering if available; otherwise create/use the demo engineering space and record its key.

### Page 1 — Decision: Payment retry idempotency

Include:

- Context: provider timeout can occur after authorization commit.
- Decision: every retry must reuse the original idempotency key.
- Status: **Proposed, awaiting payment-provider confirmation**.
- Owner: Maya Chen.
- Linked Jira issues: issue 8 and issue 16 summaries/keys.
- Consequence: automatic retry stays disabled until confirmation lands.

This page should be found by `explain-blocker` for issue 8.

### Page 2 — Release decision log: Checkout 2.4.0

Include:

- Target release: Checkout 2.4.0.
- Go criteria: no unresolved payment-safety blocker, rollback approved, accessibility contrast pass.
- Current decision: **No-go until payment idempotency and rollback approval are resolved**.
- Open questions: provider contract, database rollback owner, design-token publication.
- Links/summaries for issues 8, 9, and 11.

This page supports the go/no-go narrative and shows Confluence context is not decorative.

## Expected analysis story

With the local sample data and a 5-day stale threshold, the deterministic engine produces:

- 7/15 done, 8 open, 3 blocked issues
- Score **28/100**
- Recommendation **NO-GO**
- Largest deduction: blockers at the 30-point cap

The live score may differ if assignees, timestamps, or link types differ. Before recording, run the analysis once, capture the actual score, and update narration to match the live result. Never narrate the sample score over a different live score.

## Demo video outline (<5 minutes)

### 0:00–0:25 — Pain

“Release meetings stall because blockers live across Jira links, comments, ownership gaps, and Confluence decisions. Release Radar turns that evidence into one transparent ship decision.”

Show the Jira project and fix version `2.4.0`.

### 0:25–1:15 — Project page

Open Release Radar project page. Enter fix version `2.4.0`, stale threshold, run analysis.

Call out:

- Score and NO-GO recommendation
- Completion count
- Deduction breakdown, especially blockers
- Ranked risks with owners/status

### 1:15–2:15 — Rovo agent

Ask: “Is Checkout 2.4.0 ready to ship? Explain the evidence.”

Show the agent calling `get-release-risks` and answering with score, blockers, and next actions. Emphasize that the score is deterministic and the agent is not inventing it.

### 2:15–3:05 — Explain one blocker

Ask: “Why is the payment retry issue blocked?”

Show `explain-blocker` returning:

- Blocking Jira link
- Recent comments about duplicate charge risk
- Related Confluence decision page and its proposed/unapproved status

### 3:05–3:50 — MCP bonus proof

From Rovo Studio custom agent or an approved third-party MCP client, call the Release Radar MCP tool for the same fix version.

Say explicitly: “The same Forge actions are exposed through `rovo:mcp`, so other agents can reuse the release evidence.”

If external MCP is unavailable on the demo site, show the tool in Rovo Studio and the manifest module briefly; do not fake an external-client call.

### 3:50–4:35 — Go/no-go draft

Ask the agent to draft the go/no-go brief. Show the markdown brief with recommendation, deductions, top risks, and next actions.

State the safety boundary: “Drafting is default. Release Radar publishes to Jira or Confluence only after an explicit request and destination.”

Optionally publish to the release issue if time and permissions are already verified.

### 4:35–4:55 — Close

“Release Radar gives software teams a reproducible readiness score, cited blockers, and a decision brief—inside Jira, through Rovo, and as MCP tools for other agents.”

End on the project page score.

## Recording checklist

- Use live seeded data, not the sample preview, for every claim.
- Blur/hide email addresses, API tokens, site admin details, and unrelated notifications.
- Keep one browser profile and one site; pre-open Jira project, Rovo Chat, Confluence pages, and MCP client tabs.
- Verify Rovo is activated before recording.
- Verify the agent chooses the intended actions with the exact prompts above.
- Verify the MCP tool is visible/callable before the take.
- Record a silent backup take of the project page in case Rovo/MCP is slow.
- Export under 5 minutes; target 4:45.
