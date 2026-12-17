# Maintainer notes

## Modern zimlet entry

The Modern zimlet is a `@zimbra/zimlet-cli` project. Its entry is replaced
by `modern/src/compat-entry.js` (see `modern/zimlet.config.js`): Zimbra
10.1.21 calls `new` on the function passed to `zimlet()`, which fails for
the arrow function zimlet-cli 20 generates.

zimlet-cli translates the JSX of `modern/src`, binds `preact` and the
`@zimbra-client` imports to the modules the client has already loaded, and
writes one `modern/build/index.js` in the module format the client loads.
Only that file goes into the package.

## Modern UI 5.0

Modern UI 5.0 (Zimbra 10.1.23) no longer puts `zimletRedux` on the zimlet
context; it is only on `context.store`. The zimlet looked for it on the
context, found nothing, and skipped both the dialog and the notification
without an error: "Send SPAM|HAM" did nothing on the first 10.1.23 server.
`modern/src/lib/redux.js` takes `context.store.zimletRedux` and falls back
to `context.zimletRedux` for the 4.x client of 10.1.21.

5.0 renders the `ActionMenuItem` icon with `createElement(icon)`, so the
icon is passed as a component. An element there makes the error boundary
drop the menu entry (seen in `oposs/zimlet-outofoffice`).

## Modern build with pnpm

CI runs the Modern project through repo-infra's `ri-ci-node-pnpm` piece in
`modern/`, which calls the scripts `check`, `test` and `build` of
`modern/package.json` in that order. `test` builds first and then runs the
whole suite in `test/`, because `test/modern-build.test.js` reads the
bundle; `check` runs the ES3 test, which needs no build. pnpm runs no
dependency install scripts unless allowed: `modern/pnpm-workspace.yaml`
allows the one of esbuild, which zimlet-cli builds with.

Node stays on the 24 line: `@zimbra/zimlet-cli` 20.0.0 declares
`engines.node` `^24.18.0`. A build with Node 26.15.0 produced the same
bundle on 2026-12-10, but that is outside the range zimlet-cli supports.

The `overrides` in `modern/pnpm-workspace.yaml` lift transitive
dependencies of zimlet-cli 20.0.0 past published advisories: `tar` (pulled
in by `gittar`, used only by `zimlet create`), `cross-spawn`,
`websocket-driver`, `terser` and `uuid`. None of them ends up in the
zimlet package. With the overrides the bundle differed from the one
without them only in webpack's numeric module ids. `ip` 2.0.1
(GHSA-2p57-rm9w-gvfp) has no patched release, so `pnpm audit` still
reports it. Drop an override once zimlet-cli itself requires a fixed
version.

## Classic files stay ES3

Zimbra compiles all Classic zimlets of an account into one bundle with
yuicompressor 2.4.2. One syntax error it does not accept, such as
`promise.catch(...)` or a reserved word as a property name, breaks the
bundle and every zimlet of the account shows `${msg.label}`.
`test/es3.test.js` guards this; the real check is
`java -jar /opt/zimbra/lib/jars/yuicompressor-2.4.2-zimbra.jar --type js <file>`.

## Config template versions

`zmzimletctl deploy` replaces a stored configuration only when the version
in `config_template.xml` is higher than the stored one. The config version
therefore changes only when the shipped properties change
(`test/template.test.js`); a zimlet release alone keeps the values an
administrator set with `zmzimletctl configure`.

## Releases

The release flow writes the release version into both `package.json`
files and the `version` of both zimlet XML
files (`.github/repo-infra.json`). The web client caches zimlets by that
version, so every deployed package needs a new one.

## Version in the core

`core/zsr-core.js` carries `VERSION` for the dialog footer. The release
flow writes it like the other version files (`.github/repo-infra.json`);
`test/version.test.js` fails when it differs from `package.json` or a
zimlet XML.

## Package

`packaging/` builds `oposs-spamham-zimbra` with nfpm in podman
(`make package`), as `oposs/zimlet-outofoffice` does. postinstall deploys
both zimlets, takes a newly deployed zimlet out of COS `default` (deploy
puts it there) and applies the settings files in `/etc/oposs-spamham-zimbra/`
right after each deploy: a raised config template version replaces the
stored configuration on deploy, which before the package cost the report
address on every such upgrade (0.10.0 rollout, 2026-11-27).

The files are the source of truth. The debconf config script loads their
values into debconf before asking, so a value edited by hand is not
overwritten with an older answer on the next upgrade. rpm scriptlets have
no terminal, so `oposs-spamham-setup` asks the same questions there.
`spamham-lib.sh` writes a file from the shipped template (current name and
config version) and keeps every property value of the old file.

The scripts read `ZIMBRA_HOME`, `SPAMHAM_SHARE`, `SPAMHAM_ETC` and
`DEBCONF_CONFMODULE` from the environment so `test/packaging.test.js` can
run them against stand-in commands. The debconf path and the real dpkg/rpm
behaviour were checked in ubuntu:24.04 and rockylinux:9 containers.
