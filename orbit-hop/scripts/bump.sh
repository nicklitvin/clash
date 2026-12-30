#!/bin/bash
# Sets the version everywhere it lives:  scripts/bump.sh 1.0.1
set -euo pipefail
v="${1:?usage: scripts/bump.sh X.Y.Z}"
cd "$(dirname "$0")/.."
sed -i.bak "s/<meta name=\"app-version\" content=\"[^\"]*\">/<meta name=\"app-version\" content=\"$v\">/" index.html
sed -i.bak "s/const VERSION = 'orbit-v[^']*';/const VERSION = 'orbit-v$v';/" sw.js
sed -i.bak "s/MARKETING_VERSION: \"[^\"]*\"/MARKETING_VERSION: \"$v\"/" ios/project.yml
rm -f index.html.bak sw.js.bak ios/project.yml.bak
grep -m1 "{ v: " game/notes.js | grep -q "'$v'" || { echo "Add $v to the top of game/notes.js first"; exit 1; }
grep -H "$v" index.html sw.js ios/project.yml
