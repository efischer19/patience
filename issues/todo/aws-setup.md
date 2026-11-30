# AWS setup, and Cloudflare DNS, for patience.eric-fischer.codes

Opened 2026-11-29. Needs: you
Priority: now
Blocked by: [deploy-workflow](../done/deploy-workflow.md)

## Why

The deploy workflow needs a bucket, a distribution, a certificate, DNS and a role. Only the owner can create those.

## Done when

- The steps in `docs/deployment.md` are done: private S3 bucket, ACM certificate in `us-east-1`, CloudFront distribution with OAC and the alternate domain, DNS record, GitHub OIDC role scoped to this repo's `main`.
- The repo variables `AWS_ROLE_ARN`, `S3_BUCKET_NAME`, `CLOUDFRONT_DISTRIBUTION_ID`, `SITE_DOMAIN` are set.
- A deploy from `main` succeeds and the site loads over HTTPS.

## Notes

Keep account IDs and ARNs out of this file: the repo is public.

- 2026-11-29: the steps are written up in [docs/deployment.md](../../docs/deployment.md), steps 1–7. The workflow skips until step 6's variables exist.
- 2026-11-29: the `eric-fischer.codes` zone is on Cloudflare, not Route 53. Steps 2 and 4 now add the ACM validation record and the `patience` CNAME there, both DNS only (grey cloud). Everything else is unchanged.
