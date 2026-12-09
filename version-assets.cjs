// Production-only cache keys. Source filenames and gameplay code stay unchanged.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const digest = data => crypto.createHash('sha256').update(data).digest('hex').slice(0, 20);

function createAssetVersioner(root) {
  const versions = new Map();
  const families = [
    { template: 'assets/aurora-ring-${key}.webp', members: ['inner','middle','outer'].map(key=>`assets/aurora-ring-${key}.webp`) },
    { template: 'assets/care-bears-snowflake-${tank.snowflake}.webp', members: [1,2,3,4].map(key=>`assets/care-bears-snowflake-${key}.webp`) }
  ];
  // All URLs for each dynamic family must agree, including static preloads.
  for (const family of families) {
    const version = digest(family.members.map(name=>`${name}:${digest(fs.readFileSync(path.join(root,name)))}`).join('\n'));
    for (const name of [family.template, ...family.members]) versions.set(name,version);
  }
  const refPattern = /((?:\.{1,2}\/|\/)?((?:assets|fonts)\/[A-Za-z0-9_./${}-]+\.(?:webp|svg|png|jpe?g|mp3|wav|woff2?|ttf|otf)))(?:\?v=[A-Za-z0-9._-]+)?(?=["'`\)\s])/g;
  function versionFor(name) {
    if (!versions.has(name)) {
      const file = path.join(root,name);
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error(`Missing asset for cache version: ${name}`);
      versions.set(name,digest(fs.readFileSync(file)));
    }
    return versions.get(name);
  }
  return function versionAssetRefs(text) {
    return text.replace(refPattern, (_match, url, name) => `${url}?v=${versionFor(name)}`);
  };
}

function versionProduction(root, out) {
  const versionRefs = createAssetVersioner(root);
  const payload = ['src/main.js','src/styles.css'];
  const outputVersions = new Map();
  for (const rel of payload) {
    const target = path.join(out,rel);
    const text = versionRefs(fs.readFileSync(path.join(root,rel),'utf8'));
    fs.writeFileSync(target,text);
    outputVersions.set(rel,digest(text));
  }
  for (const rel of ['index.html','admin/index.html']) {
    const target = path.join(out,rel);
    const text = versionRefs(fs.readFileSync(path.join(root,rel),'utf8'))
      .replace(/(\.\/)(src\/(?:main\.js|styles\.css))(?:\?v=[A-Za-z0-9._-]+)?(?=["'])/g,
        (_match,prefix,name)=>`${prefix}${name}?v=${outputVersions.get(name)}`);
    fs.writeFileSync(target,text);
  }
}
module.exports = { createAssetVersioner, versionProduction };
