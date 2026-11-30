# Deploying patience

*Written 2026-11-29 for [ADR-001](../meta/adr/ADR-001-static-pwa-on-s3.md); DNS steps revised the same day for Cloudflare. Nothing here has been run yet. Tick each step off as it's done.*

The site is static: `npm run build` writes `dist/`. [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) uploads it to a **private** S3 bucket and invalidates a **CloudFront** distribution, which serves it at **`patience.eric-fischer.codes`**. GitHub signs in to AWS with **OIDC**, so there are no AWS keys in GitHub. Until the repo variables in step 6 exist, the deploy job is skipped and doesn't fail.

Names below are suggestions. Wherever you see `ACCOUNT_ID`, `DISTRIBUTION_ID` or `BUCKET`, use your own values, and keep them out of this public repo.

## 1. S3 bucket

- Console → S3 → **Create bucket**, named e.g. `patience-eric-fischer-codes`. Region: any (us-east-1 keeps it simple).
- Leave **Block all public access** on. CloudFront reads it through OAC (step 3), and the bucket itself stays private.
- No static website hosting needed.

## 2. Certificate (must be in us-east-1)

- Console → Certificate Manager, region **N. Virginia (us-east-1)** → **Request** a public certificate for `patience.eric-fischer.codes`, with DNS validation.
- ACM shows a validation **CNAME** (name `_….patience.eric-fischer.codes`, target `_….acm-validations.aws.`). Add it in **Cloudflare** → `eric-fischer.codes` → DNS → Records as a CNAME with **Proxy status: DNS only** (grey cloud). Paste the name without the trailing `.eric-fischer.codes` if Cloudflare adds the zone itself. Wait until ACM says **Issued** (usually a few minutes).
- Leave that record in place for good: ACM uses it to renew the certificate every year.

## 3. CloudFront distribution

- Console → CloudFront → **Create distribution**.
  - **Origin:** the bucket from step 1 (the `…s3.<region>.amazonaws.com` one, *not* a website endpoint). **Origin access:** *Origin access control settings* → create a new OAC (sign requests).
  - **Viewer protocol policy:** Redirect HTTP to HTTPS. **Allowed methods:** GET, HEAD.
  - **Cache policy:** `CachingOptimized`. **Response headers policy:** `SecurityHeadersPolicy` (managed).
  - **Alternate domain name:** `patience.eric-fischer.codes`. **Custom SSL certificate:** the one from step 2.
  - **Default root object:** `index.html`.
  - **Compression:** on. HTTP/2 and HTTP/3 on. **WAF:** off (the free tier is fine; a static game doesn't need it).
- After creating it, CloudFront shows a **bucket policy** to copy. Paste it into S3 → the bucket → Permissions → Bucket policy. It lets only this distribution read the bucket.
- Note the **distribution ID** (`E…`) and its domain (`d….cloudfront.net`).
- No custom error pages are needed: the app is a single page, and deals are chosen with `?deal=N`, not with paths.

## 4. DNS (Cloudflare)

*The `eric-fischer.codes` zone is on Cloudflare (noted 2026-11-29).*

- Cloudflare → `eric-fischer.codes` → DNS → Records → **Add record**: type **CNAME**, name `patience`, target `d….cloudfront.net` (the distribution's domain from step 3), **Proxy status: DNS only** (grey cloud), TTL Auto.
- **Why DNS only, not proxied (orange cloud):** CloudFront is already the CDN and already holds the certificate. Proxying would put a second cache in front of it. The deploy's `no-cache` headers and CloudFront invalidations wouldn't reach Cloudflare's cache, and TLS would depend on Cloudflare's SSL mode. Grey cloud keeps Cloudflare as plain DNS.
- If the zone has a proxied wildcard (`*`) record, the specific `patience` record overrides it.
- Cloudflare's zone settings (SSL/TLS mode, Always Use HTTPS, caching rules) only apply to proxied records, so none of them affect this one.
- Check: `dig +short patience.eric-fischer.codes` shows `d….cloudfront.net.` followed by CloudFront addresses, not Cloudflare ones.

## 5. Deploy role (GitHub OIDC)

- **Identity provider:** scrymat's deploy already uses GitHub OIDC, so `token.actions.githubusercontent.com` is probably in IAM → Identity providers already; reuse it. If not: add an OpenID Connect provider with URL `https://token.actions.githubusercontent.com` and audience `sts.amazonaws.com`.
- **Role:** IAM → Roles → Create → *Web identity* → that provider, audience `sts.amazonaws.com`. Name e.g. `patience-deploy`. Then edit its trust policy so only this repo's `main` can use it:

  ```json
  {
    "Version": "2012-10-17",
    "Statement": [{
      "Effect": "Allow",
      "Principal": { "Federated": "arn:aws:iam::ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com" },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:efischer19@7373924/patience@1477210475:ref:refs/heads/main"
        }
      }
    }]
  }
  ```

- **The subject uses GitHub's immutable format** (`repo:<owner>@<owner id>/<repo>@<repo id>:…`), which this repo's tokens carry (`gh api repos/efischer19/patience/actions/oidc/customization/sub` shows `use_immutable_subject: true`). A trust policy with the older `repo:efischer19/patience:ref:refs/heads/main` is refused with "Not authorized to perform sts:AssumeRoleWithWebIdentity". The IDs make it safe against the repo being renamed or re-created by someone else. Found on the first real deploy, 2026-11-29.
- **Permissions:** an inline policy with only what the workflow does:

  ```json
  {
    "Version": "2012-10-17",
    "Statement": [
      { "Effect": "Allow", "Action": ["s3:ListBucket"], "Resource": "arn:aws:s3:::BUCKET" },
      { "Effect": "Allow", "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], "Resource": "arn:aws:s3:::BUCKET/*" },
      { "Effect": "Allow", "Action": "cloudfront:CreateInvalidation", "Resource": "arn:aws:cloudfront::ACCOUNT_ID:distribution/DISTRIBUTION_ID" }
    ]
  }
  ```

## 6. Repo variables

GitHub → efischer19/patience → Settings → Secrets and variables → Actions → **Variables** (not secrets; none of these are secret):

| Variable | Value |
| :--- | :--- |
| `AWS_ROLE_ARN` | the role from step 5 |
| `S3_BUCKET_NAME` | the bucket from step 1 |
| `CLOUDFRONT_DISTRIBUTION_ID` | from step 3 |
| `SITE_DOMAIN` | `patience.eric-fischer.codes` |
| `AWS_REGION` | optional; defaults to `us-east-1` |

Or from a terminal: `gh variable set AWS_ROLE_ARN --body '…'` (and so on).

## 7. First deploy and check

- GitHub → Actions → **Deploy** → *Run workflow* on `main` (or push to `main`).
- Check: `curl -sI https://patience.eric-fischer.codes/ | head -5` shows `200` and `cache-control: no-cache`. Then open it on a phone, play a move, go offline, and reload.

## How caching works

| Files | `Cache-Control` | Why |
| :--- | :--- | :--- |
| `index.html`, `sw.js`, `manifest.webmanifest` | `no-cache` | Browsers revalidate them every time, so a new deploy is seen on the next visit. |
| Everything else (`*.js`, `styles.css`, icons) | `max-age=86400` | File names aren't content-hashed, so a day, not forever. The service worker's precache, renamed on every build, is what keeps repeat visits instant and offline. |

Each deploy also invalidates `/*` in CloudFront (the first 1,000 paths a month are free).
