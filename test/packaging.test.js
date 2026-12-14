'use strict';
// Runs the package's maintainer scripts against stand-ins for su, id,
// zmzimletctl, zmprov and ldapsearch. Each stand-in appends the command it
// was given to $LOG, so a test reads back what the script ran and in which
// order.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const CLASSIC = 'ch_oetiker_report_spamham';
const MODERN = 'oetikerch-zimlet-report-spamham';

const STUBS = {
  // su - zimbra -c CMD [ARG0 ARGS...]: run CMD with sh, like the zimbra shell.
  su: `#!/bin/sh
[ "$1" = - ] && shift
shift
[ "$1" = -c ] && shift
cmd=$1; shift
exec sh -c "$cmd" "$@"
`,
  id: '#!/bin/sh\nexit 0\n',
  zmzimletctl: `#!/bin/sh
if [ "$1" = listZimlets ]; then
  printf '%b' "$FAKE_LISTING"
  exit "\${FAKE_LIST_RC:-0}"
fi
echo "zmzimletctl $*" >> "$LOG"
`,
  // Without arguments zmprov reads a batch from stdin, one command a line.
  zmprov: `#!/bin/sh
if [ $# -eq 0 ]; then
  while IFS= read -r line; do echo "zmprov $line" >> "$LOG"; done
else
  echo "zmprov $*" >> "$LOG"
fi
`,
  ldapsearch: `#!/bin/sh
cat > /dev/null
echo "ldapsearch $*" >> "$LOG"
printf '%b' "$FAKE_LDIF"
`
};

function listing(names) {
  return 'Installed Zimlets on this host:\\n  com_zimbra_x\\nInstalled Zimlets in LDAP:\\n' +
    names.map((n) => `  ${n}  (enabled)\\n`).join('') + 'Installed Zimlet Configs in LDAP:\\n';
}

function setup(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spamham-pkg-'));
  const stub = path.join(dir, 'stub');
  fs.mkdirSync(stub);
  for (const [name, body] of Object.entries(STUBS)) {
    fs.writeFileSync(path.join(stub, name), body, { mode: 0o755 });
  }
  const zimbra = path.join(dir, 'zimbra');
  if (opts.zimbra !== false) {
    fs.mkdirSync(path.join(zimbra, 'bin'), { recursive: true });
    fs.writeFileSync(path.join(zimbra, 'bin', 'zmzimletctl'), '#!/bin/sh\n', { mode: 0o755 });
    fs.writeFileSync(path.join(zimbra, 'bin', 'zmshutil'), 'zmsetvars() { :; }\n');
  }
  const share = path.join(dir, 'share');
  const etc = path.join(dir, 'etc');
  fs.mkdirSync(path.join(share, 'templates'), { recursive: true });
  fs.mkdirSync(etc);
  fs.copyFileSync(path.join(ROOT, 'classic', 'config_template.xml'), path.join(share, 'templates', `${CLASSIC}.xml`));
  fs.copyFileSync(path.join(ROOT, 'modern', 'config_template.xml'), path.join(share, 'templates', `${MODERN}.xml`));
  fs.copyFileSync(path.join(ROOT, 'packaging', 'spamham-lib.sh'), path.join(share, 'spamham-lib.sh'));
  const log = path.join(dir, 'log');
  fs.writeFileSync(log, '');
  const env = {
    PATH: `${stub}:/usr/bin:/bin`,
    LOG: log,
    ZIMBRA_HOME: zimbra,
    SPAMHAM_SHARE: share,
    SPAMHAM_ETC: etc,
    DEBCONF_CONFMODULE: path.join(dir, 'no-confmodule'),
    FAKE_LISTING: opts.listing === undefined ? listing([]) : opts.listing,
    FAKE_LIST_RC: String(opts.listRc || 0),
    FAKE_LDIF: opts.ldif || '',
    ...(opts.env || {})
  };
  const run = (script, args, input) => {
    const r = spawnSync('sh', [path.join(ROOT, 'packaging', script), ...args], { env, input: input || '', encoding: 'utf8' });
    return { code: r.status, out: r.stdout, err: r.stderr, log: fs.readFileSync(log, 'utf8').split('\n').filter(Boolean) };
  };
  return { dir, etc, share, env, run };
}

const idx = (log, re) => log.findIndex((l) => re.test(l));

test('postinstall: no Zimbra', () => {
  const t = setup({ zimbra: false });
  const r = t.run('postinstall.sh', ['configure']);
  assert.equal(r.code, 0);
  assert.match(r.out, /zmzimletctl deploy/);
  assert.equal(idx(r.log, /deploy/), -1);
});

test('postinstall: first install', () => {
  const t = setup();
  const r = t.run('postinstall.sh', ['configure']);
  assert.equal(r.code, 0, r.err);
  const order = [
    new RegExp(`^zmzimletctl deploy .*/${CLASSIC}\\.zip$`),
    new RegExp(`^zmprov mc default -zimbraZimletAvailableZimlets \\+${CLASSIC}$`),
    new RegExp(`^zmzimletctl deploy .*/${MODERN}\\.zip$`),
    new RegExp(`^zmprov mc default -zimbraZimletAvailableZimlets \\+${MODERN}$`),
    /^zmprov fc zimlet$/
  ].map((re) => idx(r.log, re));
  assert.ok(order.every((i) => i >= 0), r.log.join('\n'));
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.match(r.out, /X-ZSR-Type/);
  // COS values carry the + prefix, as Zimbra writes them
  assert.ok(r.out.includes(`+zimbraZimletAvailableZimlets +${CLASSIC} +zimbraZimletAvailableZimlets +${MODERN}`), r.out);
});

test('postinstall: upgrade keeps COS default', () => {
  const t = setup({ listing: listing([CLASSIC, MODERN]) });
  const r = t.run('postinstall.sh', ['configure', '0.10.0']);
  assert.equal(r.code, 0);
  assert.equal(r.log.filter((l) => /^zmzimletctl deploy/.test(l)).length, 2);
  assert.equal(idx(r.log, /mc default/), -1);
});

test('postinstall: applies a matching config file', () => {
  const t = setup({ listing: listing([CLASSIC, MODERN]) });
  const file = path.join(t.etc, `${CLASSIC}.xml`);
  fs.writeFileSync(file, `<zimletConfig name="${CLASSIC}" version="0.1.10"><global/></zimletConfig>\n`);
  const r = t.run('postinstall.sh', ['configure']);
  const deploy = idx(r.log, new RegExp(`deploy .*/${CLASSIC}\\.zip$`));
  assert.equal(r.log[deploy + 1], `zmzimletctl configure ${file}`);
  assert.equal(r.log.filter((l) => /configure/.test(l)).length, 1);
});

test('postinstall: skips a config file with another name', () => {
  const t = setup({ listing: listing([CLASSIC, MODERN]) });
  fs.writeFileSync(path.join(t.etc, `${MODERN}.xml`),
    '<zimletConfig name="ch_oetiker_report_spam_ham_modern" version="0.1.3"><global/></zimletConfig>\n');
  const r = t.run('postinstall.sh', ['configure']);
  assert.equal(r.code, 0);
  assert.equal(idx(r.log, /configure/), -1);
  assert.match(r.out, /not applied/);
});

test('postinstall: Zimbra not running', () => {
  const t = setup({ listing: 'connection refused\\n', listRc: 1 });
  const r = t.run('postinstall.sh', ['configure']);
  assert.equal(r.code, 0);
  assert.equal(idx(r.log, /deploy/), -1);
  assert.match(r.out, /zmzimletctl deploy/);
});

test('postinstall: abort-remove', () => {
  const t = setup();
  const r = t.run('postinstall.sh', ['abort-remove']);
  assert.equal(r.code, 0);
  assert.deepEqual(r.log, []);
  assert.equal(r.out, '');
});

test('preremove: upgrade does nothing', () => {
  for (const arg of ['upgrade', '1']) {
    const t = setup({ listing: listing([CLASSIC, MODERN]) });
    const r = t.run('preremove.sh', [arg]);
    assert.equal(r.code, 0);
    assert.deepEqual(r.log, []);
  }
});

test('preremove: remove undeploys and cleans COS lists', () => {
  const ldif = 'dn: cn=default,cn=cos,cn=zimbra\\nzimbraId: cos-1\\nobjectClass: zimbraCOS\\n' +
    `zimbraZimletAvailableZimlets: +${CLASSIC}\\nzimbraZimletAvailableZimlets: +com_zimbra_x\\n\\n`;
  const t = setup({ listing: listing([CLASSIC, MODERN]), ldif });
  const r = t.run('preremove.sh', ['remove']);
  assert.equal(r.code, 0, r.err);
  assert.ok(idx(r.log, new RegExp(`^zmzimletctl undeploy ${CLASSIC}$`)) >= 0, r.log.join('\n'));
  assert.ok(idx(r.log, new RegExp(`^zmzimletctl undeploy ${MODERN}$`)) >= 0);
  assert.ok(r.log.includes(`zmprov mc cos-1 -zimbraZimletAvailableZimlets +${CLASSIC}`), r.log.join('\n'));
  assert.equal(idx(r.log, /com_zimbra_x/), -1);
});

test('package layout', () => {
  const nfpm = fs.readFileSync(path.join(ROOT, 'packaging', 'nfpm.yaml'), 'utf8');
  for (const s of ['name: oposs-spamham-zimbra', `${CLASSIC}.zip`, `${MODERN}.zip`, '/etc/oposs-spamham-zimbra']) {
    assert.ok(nfpm.includes(s), s);
  }
  const build = fs.readFileSync(path.join(ROOT, 'packaging', 'build-packages.sh'), 'utf8');
  assert.ok(build.includes(`dist/${CLASSIC}.zip`) && build.includes(`dist/${MODERN}.zip`));
});

// --- settings asked at install (spamham-lib.sh, oposs-spamham-setup, debconf)

function lib(t, script) {
  const r = spawnSync('sh', ['-c', `. "$SPAMHAM_SHARE/spamham-lib.sh"; ${script}`], { env: t.env, encoding: 'utf8' });
  return r;
}

test('lib: writes a new file from the template', () => {
  const t = setup();
  const file = path.join(t.etc, `${CLASSIC}.xml`);
  const r = lib(t, `spamham_write "$SPAMHAM_SHARE/templates/${CLASSIC}.xml" "${file}" spam@example.org 'A & B' ''`);
  assert.equal(r.status, 0, r.stderr);
  const out = fs.readFileSync(file, 'utf8');
  const tpl = fs.readFileSync(path.join(ROOT, 'classic', 'config_template.xml'), 'utf8');
  assert.ok(out.includes('<property name="reportAddress">spam@example.org</property>'), out);
  assert.ok(out.includes('<property name="reportTeam">A &amp; B</property>'), out);
  assert.ok(out.includes('<property name="serverName"></property>'), out);
  assert.ok(out.includes(/<property name="hamStripSubject">[\s\S]*?<\/property>/.exec(tpl)[0]), out);
  assert.ok(out.includes(/<zimletConfig [^>]*>/.exec(tpl)[0]), out);
  assert.equal(fs.statSync(file).mode & 0o777, 0o644);
});

test('lib: keeps other values of an existing file', () => {
  const t = setup();
  const file = path.join(t.etc, `${CLASSIC}.xml`);
  fs.writeFileSync(file, `<zimletConfig name="${CLASSIC}" version="0.1.9">
    <global>
        <property name="reportAddress">old@example.org</property>
        <property name="reportByDomain">example.ch:desk@example.ch</property>
    </global>
</zimletConfig>
`);
  const r = lib(t, `spamham_write "$SPAMHAM_SHARE/templates/${CLASSIC}.xml" "${file}" spam@example.org Desk ''`);
  assert.equal(r.status, 0, r.stderr);
  const out = fs.readFileSync(file, 'utf8');
  assert.ok(out.includes('<property name="reportByDomain">example.ch:desk@example.ch</property>'), out);
  assert.ok(out.includes('<property name="reportAddress">spam@example.org</property>'), out);
  assert.ok(out.includes('version="0.1.10"'), out);
});

test('lib: spamham_read', () => {
  const t = setup();
  const file = path.join(t.etc, `${CLASSIC}.xml`);
  lib(t, `spamham_write "$SPAMHAM_SHARE/templates/${CLASSIC}.xml" "${file}" 'spam@example.org' 'A & B' ''`);
  assert.equal(lib(t, `spamham_read "${file}" reportAddress`).stdout, 'spam@example.org');
  assert.equal(lib(t, `spamham_read "${file}" reportTeam`).stdout, 'A & B');
  assert.equal(lib(t, `spamham_read "${t.etc}/missing.xml" reportAddress`).stdout, '');
});

test('setup: asks and writes both files', () => {
  const t = setup({ listing: listing([CLASSIC, MODERN]) });
  const r = t.run('oposs-spamham-setup', [], '\nspam@example.org\nDesk\n\n');
  assert.equal(r.code, 0, r.err);
  for (const n of [CLASSIC, MODERN]) {
    const out = fs.readFileSync(path.join(t.etc, `${n}.xml`), 'utf8');
    assert.ok(out.includes(`<zimletConfig name="${n}"`), out);
    assert.ok(out.includes('<property name="reportAddress">spam@example.org</property>'), out);
    assert.ok(out.includes('<property name="reportTeam">Desk</property>'), out);
  }
  assert.equal((r.err.match(/Report address/g) || []).length, 2, r.err);
  assert.ok(r.log.includes(`zmzimletctl configure ${t.etc}/${CLASSIC}.xml`), r.log.join('\n'));
  assert.ok(r.log.includes(`zmzimletctl configure ${t.etc}/${MODERN}.xml`));
  assert.ok(r.log.includes('zmprov fc zimlet'));
});

test('setup: EOF without address', () => {
  const t = setup();
  const r = t.run('oposs-spamham-setup', [], '\n');
  assert.equal(r.code, 1);
  assert.deepEqual(fs.readdirSync(t.etc), []);
});

function confmodule(t) {
  const file = path.join(t.dir, 'confmodule');
  fs.writeFileSync(file, `db_get() {
  case "$1" in
    */report_address) RET="$FAKE_ADDRESS" ;;
    */report_team) RET="$FAKE_TEAM" ;;
    */server_name) RET="$FAKE_SERVER" ;;
  esac
}
db_purge() { echo "db_purge" >> "$LOG"; }
db_stop() { :; }
`);
  t.env.DEBCONF_CONFMODULE = file;
  t.env.DPKG_MAINTSCRIPT_PACKAGE = 'oposs-spamham-zimbra';
}

test('postinstall: debconf answers are written', () => {
  const t = setup();
  confmodule(t);
  Object.assign(t.env, { FAKE_ADDRESS: 'spam@example.org', FAKE_TEAM: 'Desk', FAKE_SERVER: '' });
  const r = t.run('postinstall.sh', ['configure']);
  assert.equal(r.code, 0, r.err);
  for (const n of [CLASSIC, MODERN]) {
    const file = path.join(t.etc, `${n}.xml`);
    assert.ok(fs.readFileSync(file, 'utf8').includes('>spam@example.org<'));
    const d = idx(r.log, new RegExp(`deploy .*/${n}\\.zip$`));
    assert.equal(r.log[d + 2] === `zmzimletctl configure ${file}` || r.log[d + 1] === `zmzimletctl configure ${file}`, true, r.log.join('\n'));
  }
});

test('postinstall: empty debconf address', () => {
  const t = setup();
  confmodule(t);
  Object.assign(t.env, { FAKE_ADDRESS: '', FAKE_TEAM: '', FAKE_SERVER: '' });
  const r = t.run('postinstall.sh', ['configure']);
  assert.equal(r.code, 0);
  assert.deepEqual(fs.readdirSync(t.etc), []);
  assert.match(r.out, /oposs-spamham-setup/);
});

test('postremove: purge removes the files', () => {
  const t = setup();
  confmodule(t);
  for (const n of [CLASSIC, MODERN]) fs.writeFileSync(path.join(t.etc, `${n}.xml`), 'x');
  const r = t.run('postremove.sh', ['purge']);
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(fs.readdirSync(t.etc), []);
  assert.ok(r.log.includes('db_purge'));
});

test('postremove: remove keeps them', () => {
  const t = setup();
  for (const n of [CLASSIC, MODERN]) fs.writeFileSync(path.join(t.etc, `${n}.xml`), 'x');
  const r = t.run('postremove.sh', ['remove']);
  assert.equal(r.code, 0);
  assert.equal(fs.readdirSync(t.etc).length, 2);
});

test('preremove: SPAMHAM_KEEP_ZIMLETS leaves the zimlets deployed', () => {
  const t = setup({ listing: listing([CLASSIC, MODERN]), env: { SPAMHAM_KEEP_ZIMLETS: '1' } });
  const r = t.run('preremove.sh', ['remove']);
  assert.equal(r.code, 0);
  assert.equal(idx(r.log, /undeploy|^zmprov|^ldapsearch/), -1, r.log.join('\n'));
  assert.match(r.err + r.out, new RegExp(`zmzimletctl undeploy ${CLASSIC}`));
});
