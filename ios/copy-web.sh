#!/bin/bash
# Xcode build phase: copies the web game (one folder up from ios/) into the app bundle as "web".
# Runs on every build, so the app always ships the current game.js / style.css / index.html.
set -euo pipefail
# The game is one folder up from this script (found from the script itself, so it doesn't
# matter whether Xcode passes PROJECT_DIR as an absolute or a relative path).
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/web"
mkdir -p "$DEST/fonts" "$DEST/icons" "$DEST/games"
for f in index.html style.css game.js manifest.webmanifest; do
  cp "$SRC/$f" "$DEST/$f"
done
cp "$SRC"/fonts/*.woff2 "$DEST/fonts/"
cp "$SRC"/icons/*.png "$DEST/icons/"
cp "$SRC"/games/*.html "$SRC"/games/*.js "$SRC"/games/*.css "$DEST/games/"
echo "Copied the Clash web game into $DEST"
