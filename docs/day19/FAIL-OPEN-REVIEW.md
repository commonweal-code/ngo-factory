# Day 19: does the fail-closed rule stop gate scripts from passing when they should not?

Captured 30 Nov 2026. Qodo Analytics is not part of the trial licence, so the findings were read per PR with `get-pr-review-findings`.

## Question and sample

Rule 7 ("automation that decides ready or passed fails closed") was added on 7 Nov (PR 23). Do later PRs that change gate automation still get findings where it passes when it should not?

Sample: every finding on the three PRs that added or changed gate logic: PR 16 (the poller, before the rule), PR 35 (the quality gate in the poller, 18 Nov) and PR 42 (the pr-gate-check skill, 18 Nov). PR 25 (the `ci_state` fix) had no findings. All severities and types; 30 findings in total.

## What the findings show

"Wrong pass" means: a missing, empty, unreadable, stale or other-subject signal is accepted.

| PR                   | Findings | Wrong pass | Which                                                                  |
| -------------------- | -------- | ---------- | ---------------------------------------------------------------------- |
| 16 (before the rule) | 9        | 4          | `8b615c73`, `dfc06903`, `f4f51989`, `aa0e3a66`                         |
| 35 (after)           | 13       | 1          | `c5c8d58d` (a failed head lookup looked like a new commit)             |
| 42 (after)           | 8        | 6          | `042405ff`, `17cfc791`, `56ff4b86`, `69481490`, `78bf67d2`, `b9b86e28` |

The classification is mine, from each finding's title and description.

Counterexample: PR 35 had mostly a different problem. Nine of its 13 findings were about the list of Low findings getting lost, duplicated, cut or wrong. A fail-closed check would not have helped there.

## Observed and suspected

- Observed: after the rule was merged, 7 of 21 findings on gate PRs were still wrong passes, 6 of them on one new script. Issue 36, found while working on PR 35, was still open: `wait_for_review` could pass on a review of an old commit.
- Suspected, not shown: the rule says what must be true but gives no step that checks it, so a new script is written for the happy path first.

## Decision

Add a checklist to AGENTS.md, rule 7's section: a gate gets a spec for a signal that is missing, empty, unreadable, about something else, and changed between two reads.

## Tried on a real case

Issue 36. Going through the checklist for `wait_for_review` found the reported gap (unreadable head) and three more that no review had named: an unreadable or unknown CI state ended the wait, and a head that moved during the wait went unnoticed. `scripts/wait-for-review.spec.ts` has the cases; 6 of the first 12 failed on the old function; all pass on the new one.

## Not shown

Whether the checklist lowers the number of findings. That needs the next new gate script.
