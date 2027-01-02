#!/usr/bin/env bash
# คำนวณ SHA-384 SRI hash จากไฟล์จริงบน jsDelivr แล้วเติมลง index.html อัตโนมัติ
set -euo pipefail

URLS=(
  "https://cdn.jsdelivr.net/npm/lucide@0.469.0/dist/umd/lucide.min.js"
  "https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js"
  "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js"
  "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js"
  "https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js"
)

for url in "${URLS[@]}"; do
  hash=$(curl -fsSL "$url" | openssl dgst -sha384 -binary | openssl base64 -A)
  sri="sha384-${hash}"
  echo "$url -> $sri"
  python3 - "$url" "$sri" << 'PY'
import re, sys
url, sri = sys.argv[1], sys.argv[2]
with open("index.html", "r", encoding="utf-8") as f:
    html = f.read()
pat = rf'(<script[^>]*src="{re.escape(url)}"[^>]*?)(?:\s+integrity="[^"]*")?(\s+crossorigin="anonymous"[^>]*></script>)'
new_html, n = re.subn(pat, rf' integrity="{sri}"', html, count=1)
if n != 1:
    raise SystemExit(f"Failed to patch {url}")
with open("index.html", "w", encoding="utf-8") as f:
    f.write(new_html)
PY
done
echo "Done! Updated index.html with verified SHA-384 SRI hashes."
