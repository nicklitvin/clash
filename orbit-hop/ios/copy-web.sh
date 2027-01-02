#!/bin/bash
# Xcode build phase: copies the web game (one folder up from ios/) into the app bundle as "web".
# Runs on every build, so the app always ships the current game.
set -euo pipefail
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DEST="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/web"
rm -rf "$DEST"
mkdir -p "$DEST/fonts" "$DEST/icons" "$DEST/game"
cp "$SRC/index.html" "$DEST/index.html"
cp "$SRC"/fonts/*.woff2 "$DEST/fonts/"
cp "$SRC"/icons/*.png "$DEST/icons/"
cp "$SRC"/game/*.js "$SRC"/game/*.css "$SRC"/game/*.mp3 "$DEST/game/"
echo "Copied Orbit Hop into $DEST"
