# AlMualim V2

The website at [almualim.ca](https://almualim.ca): Islamic notes on Tafseer and history by Uzma Jabeen.

## How it works

| Part | Where |
|---|---|
| Website (React, built with Vite) | S3 bucket, served through API Gateway and a small read-only Lambda function (`api/site.js`) |
| Notes list (`data/library.json`) and PDFs | Second private S3 bucket. Every version is kept for a year |
| Saving changes (`api/`) | A second Lambda function behind API Gateway, login required |
| Admin login | Amazon Cognito, by email and password (10+ characters), with no public sign-up |
| Visitor counts (`/admin/visitors`) | Daily totals in their own S3 bucket. No cookies, IP addresses or outside services |
| DNS | Route 53 |

There is no database and no server to maintain. The public pages and the admin part run separately, so one can break without the other.

**CloudFront** (faster worldwide, more free downloads) is ready but switched off, because AWS must first verify the account for it. After that, set `CLOUDFRONT=true` in `infra/settings.env`.

## First-time setup

1. **AWS:** in the **us-east-1 (N. Virginia)** region, open CloudFormation, choose **Create stack**, and upload `infra/bootstrap.yaml`. Name it `almualim-bootstrap` and enter the admin's email.
2. **GitHub:** copy `DeployRoleArn` from the stack's **Outputs** into a repository secret named `AWS_ROLE_ARN` (Settings > Secrets and variables > Actions).
3. **Deploy:** run the **Deploy** workflow. Its summary shows the test address and the AWS name servers.
4. **Notes:** run the **Migrate notes** workflow with **copy**.
5. **Login:** open the test address, go to `/admin`, and use the temporary password sent by email.

## Moving the domain

1. Turn off DNSSEC at Squarespace and wait at least 24 hours.
2. Replace the name servers at Squarespace with the four from the Deploy summary. Visitors still see the old site.
3. Set `CUSTOM_DOMAIN=true` in `infra/settings.env` on `main`.
4. When the new site is ready for visitors, set `LIVE_TARGET=aws`. To go back, set it to `render`.
5. Later, transfer the registration to Route 53.

## Development

```
npm install
npm run migrate -- --out .local-data   # a local copy of the real notes
npm run dev                            # login is automatic locally
npm test
```

Pushing to `main` deploys.

## Undoing a mistake

In S3, open the content bucket, then `data/library.json`, then **Versions**. Download an earlier version and upload it again as `library.json`.

## Upkeep

Lambda's Node.js 24 is due to be retired in April 2028. Before then, change `nodejs24.x` in `infra/site.yaml` and `node24` in `package.json`.
