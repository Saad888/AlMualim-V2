#!/usr/bin/env bash
# Deploys everything. Run by .github/workflows/deploy.yml.
set -euo pipefail
cd "$(dirname "$0")/.."
source infra/settings.env
export AWS_REGION=us-east-1 AWS_DEFAULT_REGION=us-east-1

output() { # stack, output name -> value, or nothing if the stack or output doesn't exist
  aws cloudformation describe-stacks --stack-name "$1" --query "Stacks[0].Outputs[?OutputKey=='$2'].OutputValue" --output text 2>/dev/null || true
}
# Shows why a stack failed. These logs are public, so emails and account numbers are hidden.
failures() {
  aws cloudformation describe-stack-events --stack-name "$1" --output text \
    --query "reverse(StackEvents[?contains(ResourceStatus, 'FAILED')].[LogicalResourceId, ResourceType, ResourceStatusReason])" \
    | sed -E 's/[^[:space:]"(<]+@[^[:space:]")>]+/<email>/g; s/[0-9]{12}/<account>/g'
}
deploy() { # stack name, then the usual options
  local stack=$1; shift
  if ! aws cloudformation deploy --no-fail-on-empty-changeset --stack-name "$stack" "$@"; then
    echo "== Why $stack failed"; failures "$stack"; exit 1
  fi
}

if [ "$LIVE_TARGET" = aws ] && [ "$CUSTOM_DOMAIN" != true ]; then
  echo "LIVE_TARGET=aws needs CUSTOM_DOMAIN=true first."; exit 1
fi
if [ "$CUSTOM_DOMAIN" = true ] && ! dig +short NS almualim.ca @1.1.1.1 | grep -q awsdns; then
  echo "almualim.ca isn't using the AWS name servers yet, so its certificate can't be issued."; exit 1
fi

status=$(aws cloudformation describe-stacks --stack-name almualim-site --query 'Stacks[0].StackStatus' --output text 2>/dev/null || true)
if [ "$status" = ROLLBACK_COMPLETE ]; then # a first attempt that never went live: AWS requires removing it before trying again
  echo "== Clearing the failed first attempt. Why it failed:"; failures almualim-site
  echo "== Left behind by it:"
  aws cloudformation describe-stack-events --stack-name almualim-site --output text \
    --query "StackEvents[?ResourceStatus=='DELETE_SKIPPED'].[LogicalResourceId, PhysicalResourceId]"
  aws cloudformation delete-stack --stack-name almualim-site
  aws cloudformation wait stack-delete-complete --stack-name almualim-site
fi

echo "== DNS zone"
if [ -z "$(output almualim-dns ZoneId)" ]; then
  deploy almualim-dns --template-file infra/dns.yaml --parameter-overrides LiveTarget=render
fi

echo "== Storage, login, API and delivery"
npm run build:api
(cd build/api && rm -f ../api.zip && TZ=UTC touch -t 202001010000 index.mjs && zip -qX ../api.zip index.mjs)
code_bucket=$(aws ssm get-parameter --name /almualim/artifact-bucket --query Parameter.Value --output text)
code_key="api/$(sha256sum build/api/index.mjs | cut -c1-32).zip"
aws s3 cp --only-show-errors build/api.zip "s3://$code_bucket/$code_key"
account=$(aws sts get-caller-identity --query Account --output text)
deploy almualim-site --template-file infra/site.yaml --capabilities CAPABILITY_IAM --parameter-overrides \
  CodeBucket="$code_bucket" CodeKey="$code_key" RoleBoundaryArn="arn:aws:iam::$account:policy/almualim-boundary" \
  CloudFront="$CLOUDFRONT" CustomDomain="$CUSTOM_DOMAIN" ZoneId="$(output almualim-dns ZoneId)"

echo "== Website"
VITE_COGNITO_DOMAIN=$(output almualim-site LoginDomain) VITE_COGNITO_CLIENT_ID=$(output almualim-site LoginClientId) npm run build
site="s3://$(output almualim-site SiteBucket)"
# Text files are stored compressed. Assets go first and index.html last, so visitors never get a page whose files aren't there yet.
find dist/assets dist/static -type f \( -name '*.js' -o -name '*.css' -o -name '*.svg' \) -exec sh -c 'gzip -9n "$1" && mv "$1.gz" "$1"' _ {} \;
upload() { # folder, cache time
  local text=(--exclude '*' --include '*.js' --include '*.css' --include '*.svg')
  aws s3 cp --only-show-errors --recursive "dist/$1" "$site/$1" --cache-control "$2" "${text[@]}" --content-encoding gzip
  aws s3 cp --only-show-errors --recursive "dist/$1" "$site/$1" --cache-control "$2" --exclude '*.js' --exclude '*.css' --exclude '*.svg'
}
upload assets 'public, max-age=31536000, immutable'
upload static 'public, max-age=86400'
aws s3 cp --only-show-errors dist/favicon.ico "$site/favicon.ico" --cache-control 'public, max-age=86400'
aws s3 cp --only-show-errors dist/index.html "$site/index.html" --cache-control no-cache --content-type 'text/html; charset=utf-8'

echo "== Live DNS records ($LIVE_TARGET)"
deploy almualim-dns --template-file infra/dns.yaml --parameter-overrides LiveTarget="$LIVE_TARGET" \
  ApexTarget="$(output almualim-site ApexTarget)" ApexTargetZone="$(output almualim-site ApexTargetZone)" WwwTarget="$(output almualim-site WwwTarget)"

echo "== Checking the new site"
address=$(output almualim-site TestAddress)
check() { # path, expected status
  local got; got=$(curl -s -o /dev/null -w '%{http_code}' --retry 4 --retry-all-errors "$address$1")
  echo "$got $1"; [ "$got" = "$2" ] || { echo "Expected $2"; exit 1; }
}
check / 200
check /surah/2 200
check "/$(cd dist && ls assets/index-*.js | head -1)" 200
check /static/img/Title.svg 200
check /api/library 401 # must refuse visitors who aren't logged in

{
  echo "### Deployed"
  echo "- Test address: $address"
  echo "- Real address shows: **$LIVE_TARGET**"
  echo "- AWS name servers: \`$(output almualim-dns NameServers)\`"
} | tee -a "${GITHUB_STEP_SUMMARY:-/dev/null}"
