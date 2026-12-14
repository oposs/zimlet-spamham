# Renamed zimlets, deb/rpm package and branding — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship the Send SPAM|HAM zimlets under new names, as an `oposs-spamham-zimbra` .deb/.rpm published to gitea.oetiker.ch, with an OETIKER+PARTNER footer and the version in the dialog.

**Architecture:** Rename everything in place (no compatibility layer). The version and the brand live in `core/zsr-core.js`, shared by both clients; the release flow updates the version there. Packaging is a port of `~/checkouts/zimlet-outofoffice/packaging/` (nfpm in podman, postinstall deploys, preremove undeploys), with paths overridable by environment variables so `node --test` can run the scripts against stub Zimbra commands.

**Tech Stack:** ES3/ES5 JS (Classic, core), Preact + zimlet-cli 20 (Modern), node:test, POSIX sh, nfpm (docker.io/goreleaser/nfpm via podman), GitHub Actions with repo-infra v2.

**Spec:** `docs/superpowers/specs/2026-12-14-spamham-package-design.md`

## Global Constraints

- Classic zimlet name: `ch_oetiker_report_spamham`. Modern zimlet name: `oetikerch-zimlet-report-spamham`. No file, identifier or doc in the repo keeps `spam_ham_classic` / `spam_ham_modern` except CHANGES.md history entries.
- Package name `oposs-spamham-zimbra`, arch `all` (deb) / `noarch` (rpm), license MIT, maintainer `Oetiker+Partner AG`.
- Package paths: zips in `/usr/share/oposs-spamham-zimbra/`, docs in `/usr/share/doc/oposs-spamham-zimbra/`, admin config dir `/etc/oposs-spamham-zimbra/`.
- Config files: `/etc/oposs-spamham-zimbra/ch_oetiker_report_spamham.xml` and `/etc/oposs-spamham-zimbra/oetikerch-zimlet-report-spamham.xml`.
- Brand text exactly `OETIKER+PARTNER`, URL exactly `https://www.oetiker.ch`, opened with `target="_blank" rel="noopener noreferrer"`; footer reads `OETIKER+PARTNER · v<version>` with only the name linked. Not translated.
- Required headers printed by postinstall: `X-ZSR-Type`, `X-ZSR-Domain`, `X-ZSR-Server`.
- Version stays 0.10.0 in the files; the release flow raises it to 1.0.0 (release type "major", user decision 2026-12-14). Config template versions (`0.1.10` Classic, `0.1.3` Modern) stay.
- Classic and core JS stay ES3-safe (`test/es3.test.js`).
- No real mail addresses in code, tests or docs: use `example.org` / `example.ch`.
- All commands at most 4 CPUs; podman with `--cpus=4`.
- Code, comments, commits in English; no reference to AI tools.

## Review Focus

1. A config file in `/etc/oposs-spamham-zimbra/` whose `<zimletConfig name=...>` is the other zimlet (or an old name): must not be applied; postinstall warns and goes on. Test in Task 5.
2. Upgrade where a zimlet is already in LDAP: must not be removed from COS `default` (the admin may have put it there). Test in Task 5.
3. Zimbra installed but not running (`zmzimletctl listZimlets` fails): deploy nothing, print the manual steps, exit 0, package install succeeds. Test in Task 5.
4. Package upgrade calls preremove (`upgrade` / rpm `1`): must not undeploy anything. Test in Task 5.
5. Version drift: `core` VERSION, both zimlet XMLs, `package.json`, `modern/package.json` must agree, or the footer shows a wrong version. Test in Task 2.

---

### Task 1: Rename the zimlets

**Files:**
- Rename (git mv): `classic/ch_oetiker_report_spam_ham_classic{.js,.css,.properties,_de.properties,.xml}` → `classic/ch_oetiker_report_spamham{.js,.css,.properties,_de.properties,.xml}`
- Rename: `modern/ch_oetiker_report_spam_ham_modern{.xml,.properties,_de.properties}` → `modern/oetikerch-zimlet-report-spamham{.xml,.properties,_de.properties}`
- Modify: both XMLs (`name`, `<include>`, `<includeCSS>`, `<handlerObject>`), `classic/config_template.xml` and `modern/config_template.xml` (`<zimletConfig name=...>`), the Classic JS (handler object `ch_oetiker_report_spamham_HandlerObject`), `modern/src/lib/config.js` (`NAME`), `modern/package.json` (`name`), `Makefile` (file lists, targets `dist/ch_oetiker_report_spamham.zip`, `dist/oetikerch-zimlet-report-spamham.zip`), `.github/repo-infra.json` (`version_files` paths and patterns, `release_assets` zip names), `.github/workflows/release-build-local.yml` (XML paths in the version check), `README.md`, `docs/maintainer-notes.md`
- Test: `test/classic.test.js`, `test/es3.test.js`, `test/template.test.js`, `test/modern.test.js`, new `test/names.test.js`

**Interfaces:**
- Produces: the names above; `make classic modern` builds `dist/ch_oetiker_report_spamham.zip` and `dist/oetikerch-zimlet-report-spamham.zip`.

- [ ] **Step 1: Write `test/names.test.js`** with tests:
  - `zimlet XML names`: `classic/ch_oetiker_report_spamham.xml` has `<zimlet name="ch_oetiker_report_spamham"` and `<handlerObject>ch_oetiker_report_spamham_HandlerObject</handlerObject>`; `modern/oetikerch-zimlet-report-spamham.xml` has `<zimlet name="oetikerch-zimlet-report-spamham"`.
  - `config template names`: `classic/config_template.xml` → `name="ch_oetiker_report_spamham"`, `modern/config_template.xml` → `name="oetikerch-zimlet-report-spamham"`.
  - `modern NAME`: `require('../modern/src/lib/config.js').NAME === 'oetikerch-zimlet-report-spamham'`.
  - `no old names left`: `git ls-files` output, excluding `CHANGES.md` and `docs/superpowers/`, contains no file whose path or content matches `/spam_ham_(classic|modern)/`.
- [ ] **Step 2: Run** `node --test test/names.test.js` — expected FAIL (files missing).
- [ ] **Step 3: Rename and edit** the files listed above. Update existing tests to load the new paths and handler name (`test/es3.test.js` FILES, `test/classic.test.js` loader and `new ctx.ch_oetiker_report_spamham_HandlerObject()`, `test/template.test.js` expected names). The repo-infra.json version_files keep the same shape with the new names in path, pattern, replacement and verify.
- [ ] **Step 4: Run** `taskset -c 0-3 make test` and `taskset -c 0-3 make classic modern`, then `unzip -l` on both zips — expected: all tests pass; Classic zip holds `ch_oetiker_report_spamham.{xml,js,css,properties}`, `_de.properties`, `config_template.xml`, `zsr-core.js`, `report.png`; Modern zip holds `oetikerch-zimlet-report-spamham.xml`, its properties, `config_template.xml`, `index.js`.
- [ ] **Step 5: Run** `python3 ~/.claude/plugins/cache/oposs-plugins/repo-infra/2.21.0/skills/repo-infra/scripts/repo_infra check` — expected exit 0.
- [ ] **Step 6: Commit** `Rename the zimlets to ch_oetiker_report_spamham and oetikerch-zimlet-report-spamham`.

### Task 2: Version and brand in core

**Files:**
- Modify: `core/zsr-core.js`, `.github/repo-infra.json`
- Test: new `test/version.test.js`

**Interfaces:**
- Produces: `ZsrCore.VERSION` (string, e.g. `'0.10.0'`), `ZsrCore.BRAND` = `{ name: 'OETIKER+PARTNER', url: 'https://www.oetiker.ch' }`.

- [ ] **Step 1: Write `test/version.test.js`**:
  - `versions agree`: `core.VERSION` equals `package.json` version, `modern/package.json` version, and the `version="..."` of both zimlet XMLs.
  - `brand`: `assert.deepEqual(core.BRAND, { name: 'OETIKER+PARTNER', url: 'https://www.oetiker.ch' })`.
  - `release flow updates core`: `.github/repo-infra.json` `version_files` has an entry with `path: 'core/zsr-core.js'` whose `pattern`, applied as a multiline regex to the file, matches exactly once.
- [ ] **Step 2: Run** `node --test test/version.test.js` — expected FAIL.
- [ ] **Step 3: Implement**: in `core/zsr-core.js` add, near the top of the IIFE, the line `    var VERSION = '0.10.0';` and a `BRAND` object; export both. repo-infra.json entry: pattern `^    var VERSION = '[^']*';`, replacement `    var VERSION = '$VERSION';`, verify `^    var VERSION = '$VERSION';`.
- [ ] **Step 4: Run** `taskset -c 0-3 make test` and the repo-infra check — expected pass / exit 0.
- [ ] **Step 5: Commit** `Carry the version and the brand in the core`.

### Task 3: Classic dialog footer

**Files:**
- Modify: `classic/ch_oetiker_report_spamham.js` (`_showDialog`), `classic/ch_oetiker_report_spamham.css`
- Test: `test/classic.test.js`

**Interfaces:**
- Consumes: `ZsrCore.VERSION`, `ZsrCore.BRAND` (Task 2).

- [ ] **Step 1: Write test** `classic dialog shows the brand footer`: in the existing vm context, define a fake `DwtDialog` (constructor storing params; `setContent(html)` records html; `getButton()` returns `{ setText() {} }`; `setButtonListener`, `popup`, `popdown`, `dispose` no-ops; `DwtDialog.OK_BUTTON`/`CANCEL_BUTTON` constants), plus `Dwt.getNextId`, `AjxListener`, `AjxStringUtil.htmlEncode` if the context lacks them. Call the real `HandlerObject.prototype._showDialog({title:'T', text:'x', headersOnly:'H', wholeMail:'W', cancel:'C', send:'S'}, () => {})`. Assert the recorded html contains
  `<p class="ZhrBrand"><a href="https://www.oetiker.ch" target="_blank" rel="noopener noreferrer">OETIKER+PARTNER</a> &middot; v` + `core.VERSION` + `</p>`, after the `ZhrChoice` paragraph and inside the `ZhrDialog` div.
- [ ] **Step 2: Run** `node --test test/classic.test.js` — expected the new test FAILs.
- [ ] **Step 3: Implement**: append the footer paragraph in `_showDialog`, built from `ZsrCore.BRAND` and `ZsrCore.VERSION` (both html-encoded). CSS `.ZhrBrand`: `margin-top: 0.8em !important; font-size: 0.85em; color: #777; text-align: right;` and `.ZhrBrand a { color: inherit; }`.
- [ ] **Step 4: Run** `taskset -c 0-3 make test` — expected all pass, including `es3.test.js`.
- [ ] **Step 5: Commit** `Show the OETIKER+PARTNER footer and the version in the Classic dialog`.

### Task 4: Modern dialog footer

**Files:**
- Modify: `modern/src/components/report-dialog/index.js`, `modern/src/components/report-dialog/style.less`
- Test: `test/modern-build.test.js`

**Interfaces:**
- Consumes: `ZsrCore.VERSION`, `ZsrCore.BRAND`.

- [ ] **Step 1: Write test** `modern bundle carries the brand footer` (skipped without a build, as the other tests in the file): `build/index.js` contains `https://www.oetiker.ch`, `OETIKER+PARTNER`, `noopener noreferrer` and the string `core.VERSION`.
- [ ] **Step 2: Run** `taskset -c 0-3 make modern && node --test test/modern-build.test.js` — expected FAIL.
- [ ] **Step 3: Implement**: `require('../../../../core/zsr-core.js')` in the dialog as `report-item` does; after the choice div render `<p class={style.brand}><a href={core.BRAND.url} target="_blank" rel="noopener noreferrer">{core.BRAND.name}</a>{' · v' + core.VERSION}</p>`. Less `.brand`: `margin: var(--spacing-md) 0 0; font-size: 0.85em; color: var(--gray-500, #777); text-align: right;` and `a { color: inherit; }`.
- [ ] **Step 4: Run** `taskset -c 0-3 make modern test` — expected pass.
- [ ] **Step 5: Commit** `Show the OETIKER+PARTNER footer and the version in the Modern dialog`.

### Task 5: Package scripts and build

**Files:**
- Create: `packaging/nfpm.yaml`, `packaging/postinstall.sh`, `packaging/preremove.sh`, `packaging/build-packages.sh`
- Modify: `Makefile` (target `package: classic modern` → `packaging/build-packages.sh`), `.gitignore` if `dist/stage` is not already covered
- Test: new `test/packaging.test.js`

**Interfaces:**
- Consumes: the two zips from Task 1.
- Produces: `dist/oposs-spamham-zimbra_<ver>_all.deb`, `dist/oposs-spamham-zimbra-<ver>-1.noarch.rpm`.
- Script environment (defaults in parentheses; tests override): `ZIMBRA_HOME` (`/opt/zimbra`), `SPAMHAM_SHARE` (`/usr/share/oposs-spamham-zimbra`), `SPAMHAM_ETC` (`/etc/oposs-spamham-zimbra`). Every Zimbra command runs as `su - zimbra -c '<cmd>'`; Zimbra is present when `$ZIMBRA_HOME/bin/zmzimletctl` is executable and `id zimbra` succeeds.

Behaviour (port from `~/checkouts/zimlet-outofoffice/packaging/`, read those files first):

- `postinstall.sh "$1"`: `abort-*` → exit 0 silently. No Zimbra → print manual steps, exit 0. `zmzimletctl listZimlets` fails or lacks `Installed Zimlets in LDAP:` → print manual steps and next steps, exit 0. Else per zimlet (Classic first): `zmzimletctl deploy $SPAMHAM_SHARE/<name>.zip`; if the name was not in the LDAP listing, `zmprov mc default -zimbraZimletAvailableZimlets +<name>`; if `$SPAMHAM_ETC/<name>.xml` exists and contains `<zimletConfig name="<name>"`, `zmzimletctl configure $SPAMHAM_ETC/<name>.xml`, else if it exists print `<file>: zimletConfig name is not <name>; not applied`. Then `zmprov fc zimlet`. Print next steps: write the config files (copy `config_template.xml` from the zip, set `reportAddress`/`reportTeam`), `zmprov mc <cos> +zimbraZimletAvailableZimlets ch_oetiker_report_spamham +zimbraZimletAvailableZimlets oetikerch-zimlet-report-spamham`, `zmprov mcf +zimbraCustomMimeHeaderNameAllowed X-ZSR-Type +zimbraCustomMimeHeaderNameAllowed X-ZSR-Domain +zimbraCustomMimeHeaderNameAllowed X-ZSR-Server`. Always exit 0.
- `preremove.sh "$1"`: acts only on `remove` (deb) and `0` (rpm); anything else exit 0 with no command run. Undeploys each zimlet listed in LDAP, then removes their values from `zimbraZimletAvailableZimlets` of every COS and account with the LDAP search + `zmprov` batch of outofoffice's `remove_zimlet_settings` (zmshutil sourced from `$ZIMBRA_HOME/bin/zmshutil`). No hook check, no FORCE variable. Never fails the removal; prints commands on failure. Leaves `$SPAMHAM_ETC`.
- `nfpm.yaml`: name, arch `all`, version `${VERSION}`, section `mail`, description `Send SPAM|HAM zimlets for the Zimbra Classic and Modern web clients`, contents per Global Constraints (`/etc/oposs-spamham-zimbra` as `type: dir`, mode 0755), README, `docs/INSTALL.md`, LICENSE as `copyright`; scripts postinstall/preremove.
- `build-packages.sh`: as outofoffice's without the JAR; ZIMLETS `dist/ch_oetiker_report_spamham.zip dist/oetikerch-zimlet-report-spamham.zip`.

- [ ] **Step 1: Write `test/packaging.test.js`.** Harness: per test a temp dir under `os.tmpdir()` with `zimbra/bin/zmzimletctl` (executable, unused), `share/`, `etc/`, and a `stub/` dir first in `PATH` holding executable stubs that append `"<cmd> <args>"` lines to `$LOG`: `su` (runs the string after `-c` with `sh -c`), `id` (exit 0), `zmzimletctl` (`listZimlets` prints `$FAKE_LISTING` and exits `$FAKE_LIST_RC`), `zmprov`, `ldapsearch` (prints `$FAKE_LDIF`), and `zimbra/bin/zmshutil` defining `zmsetvars() { :; }`. Run `sh packaging/postinstall.sh <arg>` via `child_process.spawnSync` with `ZIMBRA_HOME`, `SPAMHAM_SHARE`, `SPAMHAM_ETC`, `LOG`. Tests:
  - `postinstall: no Zimbra` (no `zimbra/bin/zmzimletctl`): exit 0, stdout mentions `zmzimletctl deploy`, log has no `deploy`.
  - `postinstall: first install` (listing has the header, neither name): log has, in this order, `zmzimletctl deploy .../ch_oetiker_report_spamham.zip`, `zmprov mc default -zimbraZimletAvailableZimlets +ch_oetiker_report_spamham`, the same pair for `oetikerch-zimlet-report-spamham`, then `zmprov fc zimlet`; stdout contains `X-ZSR-Type`.
  - `postinstall: upgrade keeps COS default` (both names in listing): two deploys, no `mc default`.
  - `postinstall: applies a matching config file` (`etc/ch_oetiker_report_spamham.xml` with `<zimletConfig name="ch_oetiker_report_spamham"`): `configure` of that file directly after its deploy line; no configure for Modern.
  - `postinstall: skips a config file with another name` (`etc/oetikerch-zimlet-report-spamham.xml` naming `ch_oetiker_report_spam_ham_modern`): no configure, stdout contains `not applied`, exit 0.
  - `postinstall: Zimbra not running` (`FAKE_LIST_RC=1`): no deploy, exit 0, stdout has the manual steps.
  - `postinstall: abort-remove` : exit 0, empty log, empty stdout.
  - `preremove: upgrade does nothing` for args `upgrade` and `1`: empty log.
  - `preremove: remove undeploys and cleans COS lists` (both names in listing; `FAKE_LDIF` with one COS entry holding `zimbraZimletAvailableZimlets: +ch_oetiker_report_spamham`): log has `zmzimletctl undeploy` for both and a `zmprov` batch line `mc <id> -zimbraZimletAvailableZimlets +ch_oetiker_report_spamham`; exit 0.
  - `package layout`: `packaging/nfpm.yaml` names `oposs-spamham-zimbra`, both zip names and `/etc/oposs-spamham-zimbra`; `packaging/build-packages.sh` ZIMLETS names both zips.
- [ ] **Step 2: Run** `node --test test/packaging.test.js` — expected FAIL.
- [ ] **Step 3: Write** the four packaging files per the behaviour above; `chmod +x` the scripts; add the Makefile `package` target. Run `shellcheck packaging/*.sh` if installed.
- [ ] **Step 4: Run** `taskset -c 0-3 make test` — expected pass.
- [ ] **Step 5: Build** `taskset -c 0-3 make package`, then `dpkg-deb -c dist/oposs-spamham-zimbra_*_all.deb` and `rpm -qlp dist/oposs-spamham-zimbra-*.noarch.rpm` (or `podman run` with an rpm image if rpm is missing) — expected: both zips under `/usr/share/oposs-spamham-zimbra/`, `/etc/oposs-spamham-zimbra/`, docs; `dpkg-deb -I` lists `postinst` and `prerm`.
- [ ] **Step 6: Commit** `Package the zimlets as oposs-spamham-zimbra (.deb and .rpm)`.

### Task 5b: Ask for the settings at install

**Files:**
- Create: `packaging/spamham-lib.sh` (installed as `/usr/share/oposs-spamham-zimbra/spamham-lib.sh`), `packaging/oposs-spamham-setup` (installed as `/usr/sbin/oposs-spamham-setup`, 0755), `packaging/debian/templates`, `packaging/debian/config`, `packaging/postremove.sh`
- Modify: `packaging/nfpm.yaml` (contents for the lib, the setup command, both `config_template.xml` copies as `/usr/share/oposs-spamham-zimbra/templates/<name>.xml`; `deb.scripts.templates`/`deb.scripts.config`; `postremove`), `packaging/postinstall.sh`, `packaging/build-packages.sh` (stage the two templates)
- Test: `test/packaging.test.js`

**Interfaces:**
- `spamham-lib.sh` (POSIX sh + awk; sourced): `spamham_read <file> <property>` prints the property value (empty if file or property missing); `spamham_write <template> <file> <address> <team> <server>` writes `<file>` (mode 0644) from `<template>`, keeping every property value present in an existing `<file>`, then setting `reportAddress`/`reportTeam`/`serverName` to the given values, XML-escaping `&`, `<`, `>`, `"`. Multi-line values (`hamStripSubject`) are carried over unchanged.
- debconf questions (type `string`): `oposs-spamham-zimbra/report_address` (priority high), `oposs-spamham-zimbra/report_team` (medium), `oposs-spamham-zimbra/server_name` (medium).
- `postinstall.sh` before the deploy loop: if `$DEBCONF_CONFMODULE` (default `/usr/share/debconf/confmodule`) exists and `DPKG_MAINTSCRIPT_PACKAGE` is set, source it, `db_get` the three answers; non-empty address → `spamham_write` both files; empty → print `No report address given; run oposs-spamham-setup`. Without debconf and without files: print `Run oposs-spamham-setup to set the report address`. Paths of lib and templates under `$SPAMHAM_SHARE`.
- `packaging/debian/config`: for each question with no `seen` flag, `db_set` the default from `spamham_read` of the Classic file in `$SPAMHAM_ETC`; `db_input` + `db_go`.
- `oposs-spamham-setup [--etc DIR]`: reads answers from stdin with prompts on stderr, defaults shown in brackets from the existing Classic file; repeats the address prompt until non-empty (EOF → exit 1, nothing written); writes both files; if Zimbra present, `zmzimletctl configure` both and `zmprov fc zimlet`.
- `postremove.sh`: `purge` only → remove the two files in `$SPAMHAM_ETC` and, when the confmodule exists, `db_purge`. Anything else: nothing.

- [ ] **Step 1: Write tests** in `test/packaging.test.js`:
  - `lib: writes a new file from the template`: template = `classic/config_template.xml` (name already `ch_oetiker_report_spamham`), address `spam@example.org`, team `A & B`, server empty → file has `<property name="reportAddress">spam@example.org</property>`, `<property name="reportTeam">A &amp; B</property>`, the template's `hamStripSubject` block verbatim, and the template's `version="..."`.
  - `lib: keeps other values of an existing file`: existing file with `reportByDomain` = `example.ch:desk@example.ch` and an older `version="0.1.9"` → output keeps that `reportByDomain`, carries the template's version.
  - `lib: spamham_read` returns `spam@example.org` from that file and empty for a missing file.
  - `setup: asks and writes both files`: stdin `"\nspam@example.org\nDesk\n\n"` (first empty address rejected) → both files in `--etc` dir with the address, exit 0, stderr shows the prompt twice for the address; with Zimbra stub present the log has `configure` for both files and `fc zimlet`.
  - `setup: EOF without address` → exit 1, no files.
  - `postinstall: debconf answers are written` (fake confmodule defining `db_get` that sets `RET` from `FAKE_<NAME>` env vars, `DPKG_MAINTSCRIPT_PACKAGE=oposs-spamham-zimbra`) → both files written, then `configure` after each deploy.
  - `postinstall: empty debconf address` → no files, stdout contains `oposs-spamham-setup`, exit 0.
  - `postremove: purge removes the files`, `postremove: remove keeps them`.
- [ ] **Step 2: Run** `node --test test/packaging.test.js` — expected the new tests FAIL.
- [ ] **Step 3: Implement** the files per the interfaces.
- [ ] **Step 4: Run** `taskset -c 0-3 make test` — expected pass.
- [ ] **Step 5: End-to-end check** in a container: `taskset -c 0-3 make package`; `podman run --rm --cpus=4 -v $PWD/dist:/d:ro docker.io/library/ubuntu:24.04 sh -c 'apt-get update -qq && apt-get install -y -qq debconf-utils >/dev/null && printf "oposs-spamham-zimbra oposs-spamham-zimbra/report_address string spam@example.org\n" | debconf-set-selections && DEBIAN_FRONTEND=noninteractive apt-get install -y /d/oposs-spamham-zimbra_*_all.deb && cat /etc/oposs-spamham-zimbra/*.xml && apt-get purge -y oposs-spamham-zimbra && ls /etc/oposs-spamham-zimbra'` — expected: both files with the address (no Zimbra → manual steps printed), after purge no xml files. Same with `rockylinux:9` and `dnf install` of the rpm — expected install succeeds and prints `oposs-spamham-setup`.
- [ ] **Step 6: Commit** `Ask for the report settings during installation`.

### Task 6: Release flow

**Files:**
- Modify: `.github/workflows/release-build-local.yml`, `.github/workflows/release-publish.yml`, `.github/repo-infra.json`

**Interfaces:**
- Consumes: `make package` (Task 5).

- [ ] **Step 1: Edit `release-build-local.yml`**: after the version check, run `VERSION=${{ inputs.version }} make RUN= package`; then a step checking `dpkg-deb -c` lists both zips under `/usr/share/oposs-spamham-zimbra/`; upload `dist/*.zip`, `dist/*.deb`, `dist/*.rpm` in one artifact `release-asset-zimlets`. Update the header comment.
- [ ] **Step 2: Edit `release-publish.yml`**: add the `gitea` job exactly as in `~/checkouts/zimlet-outofoffice/.github/workflows/release-publish.yml` and add it to `finalize.needs`; update the header comment.
- [ ] **Step 3: Edit `.github/repo-infra.json`**: `release_assets` = both zips + `oposs-spamham-zimbra_*_all.deb` + `oposs-spamham-zimbra-*.noarch.rpm`; add `gitea_packages` as in outofoffice (`url https://gitea.oetiker.ch`, owner `oposs`, debian `stable`/`main`, rpm group `""`).
- [ ] **Step 4: Run** the repo-infra check — expected exit 0. Run `actionlint` on the two workflows if installed.
- [ ] **Step 5: Commit** `Build and publish the packages with each release`.

### Task 7: Documentation and changelog

**Files:**
- Create: `docs/INSTALL.md`
- Modify: `README.md`, `CHANGES.md`, `docs/maintainer-notes.md`

- [ ] **Step 1: Write `docs/INSTALL.md`** (shipped in the package): add the apt repository (key URL, `stable main` line as in outofoffice's README) / dnf repo file; `apt install oposs-spamham-zimbra`; what postinstall does; the install questions (debconf, preseeding with `debconf-set-selections`), `oposs-spamham-setup` (rpm, later changes), the files in `/etc/oposs-spamham-zimbra/` and which properties to edit there by hand; COS enabling; the three headers; upgrade (config re-applied automatically); removal; switching from the old zimlet names (`zmzimletctl undeploy ch_oetiker_report_spam_ham_classic` / `_modern`, remove them from the COS lists). Example addresses only.
- [ ] **Step 2: README**: install section points to the package and `docs/INSTALL.md`; manual zip deploy stays as the alternative with the new names; mention the footer.
- [ ] **Step 3: CHANGES.md** under `[Unreleased]`: `### New` — package `oposs-spamham-zimbra` (.deb/.rpm, gitea.oetiker.ch), config files in `/etc/oposs-spamham-zimbra/` applied on every install, OETIKER+PARTNER footer with version. `### Changed` — the zimlets are renamed; an existing installation gets two new zimlets and must undeploy the old ones by hand (see `docs/INSTALL.md`).
- [ ] **Step 4: maintainer notes**: version lives in `core/zsr-core.js` too; packaging and its test harness; nfpm via podman.
- [ ] **Step 5: Run** `taskset -c 0-3 make test` and the repo-infra check (changelog gate) — expected pass / exit 0.
- [ ] **Step 6: Commit** `Document the package installation and the rename`.

Not in this plan: the screenshot `docs/dialog-classic.png` needs a running Zimbra; it is retaken during the first server install (example addresses only).
