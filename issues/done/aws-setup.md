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
- 2026-11-29, verified by an agent before the first deploy: all five repo variables set (`AWS_ROLE_ARN`, `S3_BUCKET_NAME`, `CLOUDFRONT_DISTRIBUTION_ID`, `SITE_DOMAIN` = `patience.eric-fischer.codes`, `AWS_REGION` = `us-east-1`). `eric-fischer.codes` is served by Cloudflare's nameservers, and `patience` is a DNS-only CNAME to a `cloudfront.net` distribution (CloudFront addresses, not Cloudflare's). The certificate is Amazon-issued for `patience.eric-fischer.codes`, valid to 2027-06-16. `https://patience.eric-fischer.codes/` answered 403 from S3 via CloudFront, which is what an empty private bucket behind OAC returns.
- 2026-11-29, **reopened**: the first real deploy (run 46341071972, commit `feb947a`) built and tested fine, then failed at `configure-aws-credentials` with "Not authorized to perform sts:AssumeRoleWithWebIdentity". This repo's OIDC tokens use GitHub's immutable subject, `repo:efischer19@7373924/patience@1477210475:ref:refs/heads/main`, but the trust policy in `docs/deployment.md` (step 5) had the older `repo:efischer19/patience:ref:refs/heads/main`. That was a doc error, now fixed. To do (owner): edit the `patience-prod` role's trust policy to the new subject, then re-run the failed Deploy run.
- scrymat's deploys fail with the same error and its tokens use the same format, which is probably the "deploys failing since the rename" in its `unblock-aws-deploys` issue. Not filed here: that repo's issue already covers it.
- 2026-11-29, three more fixes by the owner, each found by re-running the deploy: (1) the role's trust policy subject changed to the immutable form; (2) the role's inline permissions policy still had the literal `BUCKET`/`DISTRIBUTION_ID` placeholders, giving `AccessDenied` on `s3:ListBucket`; (3) the distribution had no default root object, so `/` was 403 while `/index.html` was 200. After those, run 46341356606 succeeded end to end (build, test, OIDC, S3 sync, invalidation, smoke test).
- Live check: `/`, `/sw.js` and `/manifest.webmanifest` return 200 with `no-cache`; assets return 200 with `max-age=86400`; source maps aren't published (403). In headless Chrome at 390×844 the app loads (52 cards, deal 42), the service worker takes control, and an offline reload still plays.

Resolved: 2026-11-29: live at https://patience.eric-fischer.codes, deployed from `main` by `.github/workflows/deploy.yml`.

## For the reviewer

- **What:** closes `aws-setup`. No code changes. This merge's own Deploy run is the check that a plain merge deploys without a manual re-run.
- **Check:** the Deploy run for this commit, and https://patience.eric-fischer.codes.
- **Tested:** the live checks above.
- **On merge:** deploys.
- **Left:** `voiceover-check`. scrymat's deploy likely needs the same trust-policy fix (its `unblock-aws-deploys` issue).
- Manual: none
