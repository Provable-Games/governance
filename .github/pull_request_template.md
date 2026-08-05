## Summary

### What changed

<!-- Describe the change in 2-5 bullets. -->

### Why this change

<!-- Explain the problem, motivation, or user impact. -->

## Scope

<!-- Mark every area touched by this PR. -->

- [ ] `ui/**` (React frontend)
- [ ] `indexer/**` (Apibara indexer pipeline)
- [ ] `api/**` (REST API)
- [ ] Other (docs/chore/infra/deployment only)

## Change Type

- [ ] `feat` (new behavior)
- [ ] `fix` (bug fix)
- [ ] `refactor` (no behavior change)
- [ ] `perf` (performance improvement)
- [ ] `test` (tests only)
- [ ] `docs` (documentation only)
- [ ] `chore` (maintenance/tooling)

## Validation

### Commands run

<!-- Paste exact commands run and summarize results. -->

```bash
# example:
# cd ui && bun run lint && bun run build
```

### Area-specific verification

#### If `ui/**` changed

- [ ] `cd ui && bun run build` (runs `tsc -b` + `vite build`)
- [ ] `cd ui && bun run lint` (note: pre-existing lint errors exist on `main`; do not add new ones)
- [ ] Manual smoke test completed for impacted routes/states
- [ ] Visual evidence attached for UI changes (screenshots/GIF)
- [ ] Wallet/transaction flows re-checked if contract calls changed

#### If `indexer/**` changed

- [ ] `cd indexer && npx tsc --noEmit && npm run build`
- [ ] Drizzle migration generated and committed for any `src/lib/schema.ts` change
- [ ] Replay/idempotency/reorg impact reviewed
- [ ] Sample event payload or replay evidence included for decoder/filter changes

#### If `api/**` changed

- [ ] `cd api && npx tsc --noEmit && npm run build`
- [ ] Endpoint responses verified (status codes, decimal + hex fields)
- [ ] Cache key/TTL impact reviewed
- [ ] UI consumers in `ui/src/lib/db.ts` still match the response shape

## Risk and Rollout

### Risk level

- [ ] Low
- [ ] Medium
- [ ] High

### Rollout / rollback plan

<!-- Describe deployment sequencing (indexer/api/ui deploy independently), feature flags, and rollback steps. Note whether a reindex is required. -->

## Breaking Changes

- [ ] No breaking changes
- [ ] Breaking changes included (describe below)

<!-- If breaking: include migration steps, compatibility notes, and owner notifications. -->

## Assumptions

<!-- List assumptions made while implementing this PR. Include how each was validated (or why it could not be validated). -->

- Assumption:
  Validation:

## Exceptions

<!-- List any deviations from normal standards/process (lint/test gaps, temporary policy exceptions, non-standard patterns). -->

- Exception:
  Reason:
  Approval/Context:

## Workarounds

<!-- List temporary fixes or compromises introduced to unblock delivery. -->

- Workaround:
  Why needed:
  Removal plan (owner + trigger/date):

## Linked Issues

<!-- Closes #123, Related #456 -->

## Reviewer Notes

<!-- Include anything reviewers should focus on first. -->

### AI review routing reminder

- Frontend review: `ui/**`
- Indexer/API review: `indexer/**` + `api/**`
- General engineering review: everything else (CI, Docker, deployment config, docs)
