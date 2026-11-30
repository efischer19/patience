# Deploy workflow: GitHub Actions to S3 + CloudFront

Opened 2026-11-29. Needs: agent
Priority: next

## Why

Merging to `main` should put the site live, per [ADR-001](../../meta/adr/ADR-001-static-pwa-on-s3.md).

## Done when

- `.github/workflows/deploy.yml`: on push to `main`, build, assume the role by OIDC (`vars.AWS_ROLE_ARN`), `aws s3 sync dist/` with long cache for assets and short/no cache for `index.html`, `sw.js` and the manifest, invalidate CloudFront, smoke-test the URL.
- It skips cleanly (doesn't fail) while the repo variables aren't set yet.
- `docs/deployment.md` lists the variables it reads.

## Notes

Adapted from scrymat's `deploy-aws.yml`.
