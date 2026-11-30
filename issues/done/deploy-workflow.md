# Deploy workflow: GitHub Actions to S3 + CloudFront

Opened 2026-11-29. Needs: agent
Priority: now

## Why

Merging to `main` should put the site live, per [ADR-001](../../meta/adr/ADR-001-static-pwa-on-s3.md).

## Done when

- `.github/workflows/deploy.yml`: on push to `main`, build, assume the role by OIDC (`vars.AWS_ROLE_ARN`), `aws s3 sync dist/` with long cache for assets and short/no cache for `index.html`, `sw.js` and the manifest, invalidate CloudFront, smoke-test the URL.
- It skips cleanly (doesn't fail) while the repo variables aren't set yet.
- `docs/deployment.md` lists the variables it reads.

## Notes

Adapted from scrymat's `deploy-aws.yml`.
- No `environment:` on the job. An environment would change the OIDC subject to `…:environment:production`, which doesn't match the trust policy in the doc (`…:ref:refs/heads/main`).
- Assets get a one-day cache, not `immutable`: there's no bundler, so file names aren't hashed. Source maps aren't uploaded.
- Checked with `actionlint`. The real AWS run waits for [aws-setup](../todo/aws-setup.md).

Resolved: 2026-11-29, branch `agent/deploy-workflow`: deploy workflow plus `docs/deployment.md` with the manual AWS steps.

## For the reviewer

- **What:** `.github/workflows/deploy.yml` (build, test, OIDC, S3 sync with cache headers, invalidation, smoke test) and `docs/deployment.md` (the steps for the owner, in order).
- **Check:** `.github/workflows/deploy.yml:23`: the job is skipped until the variables exist. `docs/deployment.md` step 5: the trust policy subject must match the workflow (no environment).
- **Tested:** `actionlint`. On merge it should show as *skipped* in Actions.
- **On merge:** nothing deploys until the AWS setup is done.
- **Left:** aws-setup (owner).
- Manual: updated (`docs/deployment.md`)
