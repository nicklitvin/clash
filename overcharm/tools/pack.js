// Puts one of the games in this folder into a single html file: node tools/pack.js dice|slots out.html
const fs = require('fs'), path = require('path'), [, , name, out] = process.argv, dir = path.join(__dirname, '..', name), read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
fs.writeFileSync(out, read('index.html').replace(/<link rel="stylesheet" href="(?!https)([^"]+)">/g, (_, f) => `<style>\n${read(f)}</style>`).replace(/<script src="([^"]+)"><\/script>/g, (_, f) => `<script>\n${read(f)}</script>`));
