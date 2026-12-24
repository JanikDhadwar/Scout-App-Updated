// Copies the Markdown guides into Argus/help-content.json, which the app shows
// offline. Runs before tests and builds, so a guide can be edited on its own.
const fs = require('node:fs');
const path = require('node:path');

function syncHelp(root) {
  const guides = path.join(root, 'instructions');
  const file = path.join(root, 'Argus', 'help-content.json');
  // Older updaters archive only the app folder. Keep the committed copy there.
  if (!fs.existsSync(guides)) return false;
  const content = Object.fromEntries(fs.readdirSync(guides).filter(name => name.endsWith('.md')).sort()
    .map(name => [name, fs.readFileSync(path.join(guides, name), 'utf8').replace(/\r\n/g, '\n')]));
  const next = JSON.stringify(content, null, 2) + '\n';
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n') : '';
  if (next === current) return false;
  fs.writeFileSync(file, next);
  return true;
}

if (require.main === module && syncHelp(path.resolve(__dirname, '..'))) console.log('Updated Argus/help-content.json from the guides.');
module.exports = { syncHelp };
