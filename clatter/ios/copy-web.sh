#!/bin/bash
# Xcode build phase: copies Clatter (overcharm/dice and the files it shares) into the app bundle as "web".
# Runs on every build, so the app always ships the current game. The fonts come from the app, not from Google.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SRC="$HERE/../overcharm"
DEST="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/web"
rm -rf "$DEST"
mkdir -p "$DEST/fonts"
for d in dice shared game; do mkdir -p "$DEST/$d"; cp "$SRC/$d"/*.js "$SRC/$d"/*.css "$DEST/$d/"; done
cp "$HERE"/fonts/*.woff2 "$HERE/fonts/fonts.css" "$DEST/fonts/"
sed -e '/rel="preconnect"/d' -e 's#https://fonts.googleapis.com[^"]*#../fonts/fonts.css#' "$SRC/dice/index.html" > "$DEST/dice/index.html"
if grep -q 'https://' "$DEST/dice/index.html"; then echo "error: the page still loads something from the web"; exit 1; fi
# The newest patch note must be for the version being built.
want=$(sed -n 's/.*MARKETING_VERSION: "\([^"]*\)".*/\1/p' "$HERE/ios/project.yml")
have=$(sed -n "s/.*{ v: '\([^']*\)'.*/\1/p" "$SRC/dice/ui.js" | head -n 1)
[ "$want" = "$have" ] || { echo "error: project.yml says $want but the newest patch note is $have"; exit 1; }
echo "Copied Clatter into $DEST"
