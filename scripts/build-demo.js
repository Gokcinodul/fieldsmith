// Inlines dist/fieldsmith.js into demo/template.html → demo/index.html (one self-contained page).
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const tpl = fs.readFileSync(path.join(root, 'demo/template.html'), 'utf8');
const lib = fs.readFileSync(path.join(root, 'dist/fieldsmith.js'), 'utf8');
const repo = (pkg.repository && pkg.repository.url || '').replace(/^git\+/, '').replace(/\.git$/, '');
if (!tpl.includes('<script>/*FIELDSMITH*/</script>')) throw new Error('placeholder missing in demo/template.html');
const logo = f => 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'assets', f)).toString('base64');
const html = tpl
  .replace(/__RUUBIKO_DARK__/g, () => logo('ruubiko-logo-dark.png'))
  .replace(/__RUUBIKO_LIGHT__/g, () => logo('ruubiko-logo-light.png'))
  .replace('<script>/*FIELDSMITH*/</script>', () => '<script>' + lib + '</script>')
  .replace(/__REPO_URL__/g, repo);
fs.writeFileSync(path.join(root, 'demo/index.html'), html);
console.log('built demo/index.html');
