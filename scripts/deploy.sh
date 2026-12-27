#!/usr/bin/env bash
# Deploys everything. Run by .github/workflows/deploy.yml.
set -euo pipefail
cd "$(dirname "$0")/.."
source infra/settings.env
export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1

output() { # stack, output name -> value, or nothing if the stack or output doesn't exist
  aws cloudformation describe-stacks --stack-name "$1" --query "Stacks[0].Outputs[?OutputKey=='$2'].OutputValue" --output text 2>/dev/null || true
}
deploy() { aws cloudformation deploy --no-fail-on-empty-changeset "$@"; }

if [ "$LIVE_TARGET" = cloudfront ] && [ "$CUSTOM_DOMAIN" != true ]; then
  echo "LIVE_TARGET=cloudfront needs CUSTOM_DOMAIN=true first."; exit 1
fi
if [ "$CUSTOM_DOMAIN" = true ] && ! dig +short NS almualim.ca @1.1.1.1 | grep -q awsdns; then
  echo "almualim.ca isn't using the AWS name servers yet, so its certificate can't be issued."; exit 1
fi

echo "== DNS zone"
if [ -z "$(output almualim-dns ZoneId)" ]; then
  deploy --stack-name almualim-dns --template-file infra/dns.yaml --parameter-overrides LiveTarget=render
fi

echo "== Storage, login, API and delivery"
npm run build:api
(cd build/api && rm -f ../api.zip && TZ=UTC touch -t 202001010000 index.mjs && zip -qX ../api.zip index.mjs)
code_bucket=$(aws ssm get-parameter --name /almualim/artifact-bucket --query Parameter.Value --output text)
code_key="api/$(sha256sum build/api/index.mjs | cut -c1-32).zip"
aws s3 cp --only-show-errors build/api.zip "s3://$code_bucket/$code_key"
account=$(aws sts get-caller-identity --query Account --output text)
deploy --stack-name almualim-site --template-file infra/site.yaml --capabilities CAPABILITY_IAM --parameter-overrides \
  CodeBucket="$code_bucket" CodeKey="$code_key" RoleBoundaryArn="arn:aws:iam::$account:policy/almualim-boundary" \
  CustomDomain="$CUSTOM_DOMAIN" ZoneId="$(output almualim-dns ZoneId)"

echo "== Website"
VITE_COGNITO_DOMAIN=$(output almualim-site LoginDomain) VITE_COGNITO_CLIENT_ID=$(output almualim-site LoginClientId) npm run build
site="s3://$(output almualim-site SiteBucket)"
# Assets first and index.html last, so visitors never get a page whose files aren't there yet.
aws s3 cp --only-show-errors --recursive dist/assets "$site/assets" --cache-control 'public, max-age=31536000, immutable'
aws s3 cp --only-show-errors --recursive dist "$site" --exclude 'assets/*' --exclude index.html --cache-control 'public, max-age=86400'
aws s3 cp --only-show-errors dist/index.html "$site/index.html" --cache-control no-cache --content-type 'text/html; charset=utf-8'

echo "== Live DNS records ($LIVE_TARGET)"
domain=$(output almualim-site DistributionDomain)
deploy --stack-name almualim-dns --template-file infra/dns.yaml --parameter-overrides LiveTarget="$LIVE_TARGET" DistributionDomain="$domain"

{
  echo "### Deployed"
  echo "- Test address: https://$domain"
  echo "- Real address shows: **$LIVE_TARGET**"
  echo "- AWS name servers: \`$(output almualim-dns NameServers)\`"
} | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
