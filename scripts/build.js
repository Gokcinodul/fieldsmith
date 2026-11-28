// Builds dist/fieldsmith.js (UMD) and dist/fieldsmith.mjs (ES module) from src/core.js.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const pkg = require(path.join(root, 'package.json'));
const core = fs.readFileSync(path.join(root, 'src/core.js'), 'utf8').replace('__VERSION__', pkg.version);
const indent = core.split('\n').map(l => (l ? '  ' + l : l)).join('\n');
const banner = `/*!
 * Fieldsmith v${pkg.version} — format input fields as users type, for every locale.
 * (c) ${new Date().getFullYear()} ${pkg.author || 'Fieldsmith contributors'} · MIT License
 */
`;
const umd = `${banner}(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.Fieldsmith = factory();
})(typeof self !== 'undefined' ? self : this, function () {
${indent}
});
`;
const esm = `${banner}const Fieldsmith = (function () {
${indent}
})();

export default Fieldsmith;
export const format = Fieldsmith.format;
export const raw = Fieldsmith.raw;
export const isValid = Fieldsmith.isValid;
export const validate = Fieldsmith.validate;
export const detectCard = Fieldsmith.detectCard;
export const register = Fieldsmith.register;
`;
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/fieldsmith.js'), umd);
fs.writeFileSync(path.join(root, 'dist/fieldsmith.mjs'), esm);
console.log('built dist/fieldsmith.js and dist/fieldsmith.mjs (' + (Buffer.byteLength(umd) / 1024).toFixed(1) + ' KB unminified)');
