'use strict';
// The version shown in the dialog footer comes from the core; it must match
// every other version the release flow writes.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../core/zsr-core.js');

const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const xmlVersion = (f) => /<zimlet name="[^"]+" version="([^"]+)"/.exec(read(f))[1];

test('versions agree', () => {
  assert.equal(typeof core.VERSION, 'string');
  assert.equal(core.VERSION, JSON.parse(read('package.json')).version);
  assert.equal(core.VERSION, JSON.parse(read('modern/package.json')).version);
  assert.equal(core.VERSION, xmlVersion('classic/ch_oetiker_report_spamham.xml'));
  assert.equal(core.VERSION, xmlVersion('modern/oetikerch-zimlet-report-spamham.xml'));
});

test('brand', () => {
  assert.deepEqual(core.BRAND, { name: 'OETIKER+PARTNER', url: 'https://www.oetiker.ch' });
});

test('release flow updates core', () => {
  const cfg = JSON.parse(read('.github/repo-infra.json'));
  const entry = cfg.version_files.find((v) => v.path === 'core/zsr-core.js');
  assert.ok(entry, 'no version_files entry for core/zsr-core.js');
  const hits = read('core/zsr-core.js').match(new RegExp(entry.pattern, 'gm')) || [];
  assert.equal(hits.length, 1);
});
