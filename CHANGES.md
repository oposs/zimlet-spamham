# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
except that the first subsection is called `New` rather than `Added`. The release
workflow matches on `### New`; renaming it silently drops the section from the
release notes.

This project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### New

### Changed

### Fixed

## 1.0.2 - 2026-12-17

### Changed

- The "Send SPAM|HAM" entry in the "More" menu of the Modern client has an
  icon, like the other entries there under Zimbra 10.1.23.

### Fixed

- Under Zimbra 10.1.23 (Modern UI 5.0), "Send SPAM|HAM" in the Modern client
  opened no dialog and showed no message. Zimbra 10.1.21 works as before.

## 1.0.1 - 2026-12-14

### Changed

- The last line of the dialog reads "OP · v<version>" instead of
  "OETIKER+PARTNER · v<version>", still linked to https://www.oetiker.ch.

### Fixed

- The commands to enable the zimlets per COS, printed by the package and
  shown in the README and docs/INSTALL.md, now give the zimlet names with
  the `+` prefix: `+zimbraZimletAvailableZimlets +ch_oetiker_report_spamham`.

## 1.0.0 - 2026-12-14

### New

- The package `oposs-spamham-zimbra` (.deb and .rpm, oposs package
  repository on gitea.oetiker.ch) deploys both zimlets and asks for the
  report address, team name and server name (`oposs-spamham-setup` on rpm).
  The answers are kept in `/etc/oposs-spamham-zimbra/` and applied after
  every upgrade, so an upgrade no longer leaves the zimlets without address.
- The dialog shows "OETIKER+PARTNER · v<version>" in its last line, the
  name linked to https://www.oetiker.ch.

### Changed

- The zimlets are renamed to `ch_oetiker_report_spamham` (Classic) and
  `oetikerch-zimlet-report-spamham` (Modern). An existing installation gets
  them as two new zimlets; undeploy `ch_oetiker_report_spam_ham_classic` and
  `ch_oetiker_report_spam_ham_modern` by hand (docs/INSTALL.md).

- The Modern zimlet builds with pnpm instead of npm, and CI runs it
  through repo-infra's `ri-ci-node-pnpm` piece. The package is unchanged.
- The Modern zimlet builds with Node 24.24.0 and pnpm 11.29.0, and
  build tools pulled in by zimlet-cli are raised past known advisories
  (`tar`, `cross-spawn`, `websocket-driver`, `terser`, `uuid`). The
  package is unchanged.

## 0.10.0 - 2026-11-26

### Changed

- `reportAddress` and `reportTeam` are empty by default. After the upgrade,
  set them with `zmzimletctl configure`, because the new configuration
  template replaces the stored configuration on deploy. Until then the
  action shows an error and sends nothing.

## 0.9.0 - 2026-11-23
### Changed
- The report subject names direction and content:
  `[SPAM Report Full] <server> <account>`, `[SPAM Report Header] …`,
  `[HAM Report Full] …` or `[HAM Report Header] …` (was
  `[ZHR] SPAM|HAM Report …`). Filters on the old `[ZHR]` subject need an
  update.

## 0.8.0 - 2026-11-20
### New
- `reportByDomain` sets the report address and the team name per mail
  domain of the account: one line `<domain> <address> [team name]` per
  domain. Config templates 0.1.9 (Classic) and 0.1.2 (Modern).
- Releases on GitHub carry both zimlet packages.

### Fixed
- The Classic zimlet now reads `reportTeam`; it always showed the default
  team name before.
