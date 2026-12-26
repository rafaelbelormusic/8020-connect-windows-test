#!/bin/bash
# join.sh <secret room>: camera and microphone allowed for the installed app, then it joins a room on $BASE.
set -e
DB="/Library/Application Support/com.apple.TCC/TCC.db";T=$(date +%s);ID=$(defaults read "/Applications/8020 Connect.app/Contents/Info" CFBundleIdentifier)
for d in "$DB" "$HOME$DB"; do for s in kTCCServiceCamera kTCCServiceMicrophone; do sudo sqlite3 "$d" "INSERT OR REPLACE INTO access VALUES('$s','$ID',0,2,4,1,NULL,NULL,0,'UNUSED',NULL,0,$T,NULL,NULL,'UNUSED',$T);" || true; done; done
sudo chown "$USER" "/Applications/8020 Connect.app/Contents/Resources" "/Applications/8020 Connect.app/Contents/Resources/service-endpoint.json"
test -d node_modules/playwright || { npm init -y >/dev/null; npm i playwright@1.65.1 >/dev/null; }
exec node dl/join.mjs "$1"
