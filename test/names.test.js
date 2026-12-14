'use strict';
// The zimlet names: Classic ch_oetiker_report_spamham, Modern
// oetikerch-zimlet-report-spamham. The old names must not come back.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

test('zimlet XML names', () => {
  const classic = read('classic/ch_oetiker_report_spamham.xml');
  assert.match(classic, /<zimlet name="ch_oetiker_report_spamham"/);
  assert.match(classic, /<handlerObject>ch_oetiker_report_spamham_HandlerObject<\/handlerObject>/);
  const modern = read('modern/oetikerch-zimlet-report-spamham.xml');
  assert.match(modern, /<zimlet name="oetikerch-zimlet-report-spamham"/);
});

test('config template names', () => {
  assert.match(read('classic/config_template.xml'), /<zimletConfig name="ch_oetiker_report_spamham"/);
  assert.match(read('modern/config_template.xml'), /<zimletConfig name="oetikerch-zimlet-report-spamham"/);
});

test('modern NAME', () => {
  assert.equal(require('../modern/src/lib/config.js').NAME, 'oetikerch-zimlet-report-spamham');
});

// Files that name the old zimlets on purpose: history, the switch-over
// instructions and the test for a settings file with an old name.
const MENTION_OLD = ['CHANGES.md', 'docs/INSTALL.md', 'test/names.test.js', 'test/packaging.test.js'];

test('no old names left', () => {
  const files = execFileSync('git', ['ls-files'], { cwd: ROOT, encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && !f.startsWith('docs/superpowers/') && !MENTION_OLD.includes(f));
  const old = /spam_ham_(classic|modern)/;
  const hits = [];
  for (const f of files) {
    if (old.test(f)) { hits.push(f); continue; }
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    const buf = fs.readFileSync(p);
    if (buf.includes(0)) continue; // binary
    if (old.test(buf.toString('utf8'))) hits.push(f);
  }
  assert.deepEqual(hits, []);
});
