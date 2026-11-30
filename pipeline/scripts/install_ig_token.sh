#!/usr/bin/env bash
# Install (or renew) the Instagram Page token everywhere it is needed.
#
#   1. Put a fresh 60-day USER token in pipeline/.env as IG_ACCESS_TOKEN
#      (Graph API Explorer -> Generate Access Token -> Access Token Debugger -> Extend).
#   2. Run from anywhere:  pipeline/scripts/install_ig_token.sh
#
# The token is captured in a shell variable and piped to each tool; it is never printed.
set -euo pipefail
cd "$(dirname "$0")/.."            # pipeline/
REPO="$(cd .. && pwd)"

val() { grep -E "^$1=" .env | head -1 | cut -d= -f2- | tr -d '"'"'"; }

echo "1/5 Getting the Page token..."
PAGE_TOKEN="$(uv run python scripts/page_token.py)"
IG_USER_ID="$(val IG_USER_ID)"
META_APP_ID="$(val META_APP_ID)"
GRAPH_API_VERSION="$(val GRAPH_API_VERSION)"; GRAPH_API_VERSION="${GRAPH_API_VERSION:-v27.0}"

echo "2/5 GitHub Actions secrets and variables..."
printf %s "$PAGE_TOKEN" | gh secret set IG_ACCESS_TOKEN
val META_APP_SECRET | tr -d '\n' | gh secret set META_APP_SECRET
gh variable set IG_USER_ID --body "$IG_USER_ID"
gh variable set META_APP_ID --body "$META_APP_ID"
gh variable set GRAPH_API_VERSION --body "$GRAPH_API_VERSION"

echo "3/5 Vercel production env..."
cd "$REPO"
for kv in "IG_ACCESS_TOKEN=$PAGE_TOKEN" "IG_USER_ID=$IG_USER_ID" "GRAPH_API_VERSION=$GRAPH_API_VERSION"; do
  name="${kv%%=*}"
  npx --yes vercel env rm "$name" production --yes >/dev/null 2>&1 || true
  printf %s "${kv#*=}" | npx --yes vercel env add "$name" production >/dev/null
done

echo "4/5 Local .env files..."
PAGE_TOKEN="$PAGE_TOKEN" IG_USER_ID="$IG_USER_ID" GRAPH_API_VERSION="$GRAPH_API_VERSION" python3 - "$REPO" <<'PY'
import os, sys
repo = sys.argv[1]
want = {k: os.environ[k] for k in ("IG_USER_ID", "GRAPH_API_VERSION")}
want["IG_ACCESS_TOKEN"] = os.environ["PAGE_TOKEN"]
for path in (f"{repo}/pipeline/.env", f"{repo}/web/.env"):
    lines = open(path).read().splitlines()
    seen = set()
    for i, line in enumerate(lines):
        key = line.split("=", 1)[0]
        if key in want:
            lines[i] = f"{key}={want[key]}"
            seen.add(key)
    lines += [f"{k}={v}" for k, v in want.items() if k not in seen]
    open(path, "w").write("\n".join(lines) + "\n")
PY
unset PAGE_TOKEN

echo "5/5 Check:"
cd "$REPO/pipeline"
uv run python - <<'PY'
import os, datetime, httpx
from magang_radar.main import load_dotenv, ROOT
load_dotenv(ROOT / ".env")
d = httpx.get(
    f"https://graph.facebook.com/{os.environ.get('GRAPH_API_VERSION', 'v27.0')}/debug_token",
    params={"input_token": os.environ["IG_ACCESS_TOKEN"],
            "access_token": f"{os.environ['META_APP_ID']}|{os.environ['META_APP_SECRET']}"},
).json()["data"]
fmt = lambda t: "never" if not t else datetime.datetime.fromtimestamp(t, datetime.UTC).date().isoformat()
print(f"   token type={d.get('type')} valid={d.get('is_valid')} expires={fmt(d.get('expires_at'))} "
      f"data_access_expires={fmt(d.get('data_access_expires_at'))}")
PY
gh secret list | grep -E "IG_ACCESS_TOKEN|META_APP_SECRET" | awk '{print "   github secret: "$1}'
echo "Done."
