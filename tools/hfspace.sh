#!/bin/sh
# Call a public Hugging Face Space (Gradio API) and download its first file output.
# usage: hfspace.sh <space-host> <endpoint> <json-data-array> <out-file>
#   <json-data-array> may contain the token @UPLOAD:<path>@ to upload a local image first.
set -e
HOST="$1"; EP="$2"; DATA="$3"; OUT="$4"
case "$DATA" in *@UPLOAD:*)
  F=$(printf '%s' "$DATA" | sed -n 's/.*@UPLOAD:\([^@]*\)@.*/\1/p')
  P=$(curl -s --max-time 120 -F "files=@$F" "https://$HOST/gradio_api/upload" | python3 -c "import json,sys;print(json.load(sys.stdin)[0])")
  DATA=$(printf '%s' "$DATA" | sed "s#\"@UPLOAD:[^@]*@\"#{\"path\":\"$P\",\"meta\":{\"_type\":\"gradio.FileData\"}}#")
esac
ID=$(curl -s --max-time 60 -X POST "https://$HOST/gradio_api/call/$EP" -H "Content-Type: application/json" -d "{\"data\":$DATA}" \
  | python3 -c "import json,sys;print(json.load(sys.stdin)['event_id'])")
RES=$(curl -s --max-time 600 "https://$HOST/gradio_api/call/$EP/$ID")
URL=$(printf '%s' "$RES" | python3 -c "
import json,sys
lines=[l[6:] for l in sys.stdin.read().splitlines() if l.startswith('data: ')]
d=json.loads(lines[-1]) if lines else None
def find(o):
    if isinstance(o,dict):
        if o.get('url'): return o['url']
        for v in o.values():
            r=find(v)
            if r: return r
    if isinstance(o,list):
        for v in o:
            r=find(v)
            if r: return r
print(find(d) or '')")
[ -n "$URL" ] || { printf '%s\n' "$RES" | tail -c 400 >&2; exit 1; }
curl -s --max-time 180 -o "$OUT" "$URL"
echo "$OUT"
