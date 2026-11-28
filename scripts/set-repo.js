// One-time setup: node scripts/set-repo.js <github-user>/<repo>
// Writes the repository into package.json and the README badges and links.
const fs = require('fs');
const path = require('path');
const slug = process.argv[2];
if (!/^[\w.-]+\/[\w.-]+$/.test(slug || '')) {
  console.error('Usage: node scripts/set-repo.js <github-user>/<repo>');
  process.exit(1);
}
const [owner, name] = slug.split('/');
const root = path.join(__dirname, '..');
const swap = file => {
  const p = path.join(root, file);
  const next = fs.readFileSync(p, 'utf8')
    .replace(/__OWNER__\/__REPO__/g, `${owner}/${name}`)
    .replace(/__OWNER__/g, owner)
    .replace(/__REPO__/g, name);
  fs.writeFileSync(p, next);
};
['package.json', 'README.md', 'CONTRIBUTING.md', 'SECURITY.md', '.github/ISSUE_TEMPLATE/config.yml'].forEach(swap);
console.log(`Repository set to ${owner}/${name}. Run "npm test && npm run build:demo", then commit.`);
