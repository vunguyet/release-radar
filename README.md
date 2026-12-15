# Release Radar

**Ship or block — answered with evidence, not vibes.**

Release Radar is an Atlassian Forge app built for Codegeist 2026. It analyzes
a Jira fix version or sprint, computes a transparent 0–100 release-readiness
score, ranks the risks behind the score, explains why a specific issue is
blocked using its comments and related Confluence decision pages, and drafts
a go/no-go brief you can review before anything is published.

## Surfaces

One set of deterministic Forge actions powers three surfaces:

| Surface | Module | What it does |
| --- | --- | --- |
| Jira project page | `jira:projectPage` (UI Kit) | Pick a fix version/sprint, see score, deduction breakdown, top risks, and a brief preview |
| Rovo agent | `rovo:agent` | Ask "Is this release ready to ship?" or "Why is REL-8 blocked?" in Rovo Chat |
| MCP tools | `rovo:mcp` | The same actions exposed as tools for MCP clients and Rovo Studio |

Shared actions:

- `get-release-risks` — readiness score, recommendation, deduction
  breakdown, and ranked risks for a fix version or sprint.
- `explain-blocker` — status, assignee, recent comments, linked issues, and
  related Confluence decision/specification pages for one issue.
- `draft-go-no-go` — markdown go/no-go brief. Preview-only by default;
  publishes to a Jira comment or Confluence page only on an explicit request
  naming the destination.

The Rovo agent interprets structured evidence returned by these actions; it
never calculates the score itself and is instructed never to invent issue
keys, owners, or decisions. No Forge LLM API is called, so the app runs at
zero marginal cost.

## Deterministic scoring

The score starts at 100 and subtracts capped deductions, so one noisy signal
cannot hide the others:

| Signal | Cap |
| --- | --- |
| Blocked issues (open "is blocked by" links, `blocker` label) | −30 |
| High-priority open issues | −20 |
| Unassigned open issues | −15 |
| Stale open issues (default: not updated in 5 days) | −15 |
| Open linked dependencies | −10 |
| Incomplete-work ratio | −10 |

Recommendation: **GO** at ≥80 with no blockers, **CONDITIONAL GO** at ≥60
with at most 2 blockers, otherwise **NO-GO**. Every deduction is shown with
the issues behind it, so a release manager can audit the number.

## Demo scenario

The seeded demo (project `REL`, fix version `2.4.0`, "Checkout 2.4.0") has 15
release issues: 7 done, 3 blocked, 3 unassigned, 2 open dependencies. Live
result: **37/100 — NO-GO**, with blockers REL-9 (migration rollback plan not
approved), REL-11 (accessibility pass blocked by REL-19), and REL-8 (payment
retry double-charge risk blocked by REL-16). Asking the agent why REL-8 is
blocked cites its Jira comments plus two Confluence decision pages
("Decision: Payment retry idempotency" and "Release decision log: Checkout
2.4.0"). See `DEMO_SEED.md` for the exact data.

## Install (for judges)

- Installation link (Sharing distribution; production environment):
  https://developer.atlassian.com/console/install/c810e14b-3946-4c70-bd09-8ae0467528f7?signature=AYABeLZRzvBfwv3CDu0%2F1mUTveEAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBRX%2FquXCeYhx0kHbT6eMQIAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDE15ca%2BV8rAzHkDXWwIBEIA7PKUVNfPwzumzqehvOmYkuaN3X%2BXeCis%2FTFjzIbjzPhuSh0i1rywFOSdWwZopfroI%2BV2ESqKnm2qfZJ0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgHPEnHXmYK7Mn44O5y8XxUZAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMeDo9piwELTd0H2TkAgEQgDu8T3dnpS0teiPZbUIGIuleaqdu8x5SYZBKNeOVhU%2FI8piozJHOM9%2BrmDtgpoevY1tAvWINsq%2FHYEdA7AAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbLZOQVsgP5Wg%2FXkcW0G3aUAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwPpW5zm5v0VkQubZICARCAO2vDOv8waaK3vIQuDhynmSq0tNLANLReMxMoe%2BvPYHslfBGTI9GPjlx%2ButbepaWGf6%2F%2FfZM6pU8by98KAgAAAAAMAAAQAAAAAAAAAAAAAAAAAC1%2FYmmJ%2FbvtHnRLdLFP617%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADITreswQ%2BkEMN%2FiSS%2BUqpjSithIQfLe7IAHsHQz6nv%2B%2Fa43vXm8JbwmH7%2FoVletVBunZeq%2B4m1qIRDOsgmhhmkN41k%3D&product=jira&product=confluence
- **Jira is required; Confluence is optional** — install into Jira first,
  then connect Confluence for decision-page citations.
- The Rovo agent and MCP surfaces require **Rovo to be activated** on your
  site. The Jira project page works without Rovo.
- Scopes requested (8): `read:jira-work`, `write:jira-work`,
  `search:confluence`, `read:confluence-content.all`,
  `read:confluence-space.summary`, `write:confluence-content`,
  `read:space:confluence`, `write:page:confluence`. Write scopes are used
  only when you explicitly publish a brief.

## Development

```bash
npm install
npm test          # unit tests (scoring + route-usage regression)
forge lint        # manifest/module/scope lint
forge deploy      # development environment
forge deploy -e production
```

Requires Node ≥ 20 and the Forge CLI, logged in with an Atlassian account
that is a member of a Developer Space.

## Privacy

Release Radar runs entirely on Atlassian Forge, stores no personal data, and
calls no external services. See [PRIVACY.md](PRIVACY.md).

## License

Built for Codegeist 2026 by Nguyễn Hoàng. All rights reserved.
