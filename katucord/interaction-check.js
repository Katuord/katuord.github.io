const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync('katucord/index.html', 'utf8');
const scripts = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)]
  .map(match => match[1])
  .filter(source => source.trim());
if (!scripts.length) throw new Error('No inline scripts found');
scripts.forEach((source, index) => {
  new vm.Script(source, { filename: 'inline-script-' + (index + 1) + '.js' });
});
console.log('Validated ' + scripts.length + ' inline JavaScript block(s).');
