# Renamed zimlets, deb/rpm package and dialog branding

## Intent

The repository ships its zimlets under new names and as an installable
package, so servers install and upgrade them with `apt`/`dnf` instead of
copying zips and running `zmzimletctl` by hand. The dialog carries an
OETIKER+PARTNER line with a link and the zimlet version.

## Goals

- Zimlet names: Classic `ch_oetiker_report_spamham`, Modern
  `oetikerch-zimlet-report-spamham`. The old names
  (`ch_oetiker_report_spam_ham_classic`, `ch_oetiker_report_spam_ham_modern`)
  leave the repository completely: files, handler objects, Makefile, tests,
  `.github/repo-infra.json`, README, maintainer notes.
- Version: next release 1.0.0 (release type "major"; user decision 2026-12-14).
- Package `oposs-spamham-zimbra`, `.deb` and `.rpm`, arch `all`, built with
  nfpm and published to the oposs package registry on gitea.oetiker.ch
  (deb suite `stable`, component `main`), like `oposs/zimlet-outofoffice`.
- Release assets: the `.deb`, the `.rpm` and both zimlet zips.
- Dialog footer in Classic and Modern: `OETIKER+PARTNER · v<version>`, the
  name a link to `https://www.oetiker.ch` opening in a new tab; the version
  read from the deployed zimlet, not hard-coded.

## Non-goals

- Changing the old zimlets on zm-a15, volki and z43. They stay until they are
  undeployed by hand; the server rollout is separate work.
- Setting up the package repository on the hosts.
- Touching `oposs/zimlet-outofoffice`.
- Migrating settings or COS lists from the old zimlet names.

## Anti-goals

- A package install that leaves a deployed zimlet without report address
  enabled for users (it would only show an error).
- An upgrade that silently loses the configured report address.
- Anything internal in this public repository: no real addresses in the
  package, docs or examples.

## Approaches

1. **Copy the packaging of `zimlet-outofoffice`** (nfpm in a container,
   `packaging/` with postinstall/preremove, repo-infra Gitea publish).
   Chosen: one way of packaging zimlets across our repositories, already
   tested on Zimbra 10.1.21.
2. repo-infra `ri-release-distro-packages` per distro release: builds one
   package per codename and arch for a noarch payload; z43 runs Ubuntu 20.04,
   which that flow does not build. Rejected.
3. Hand-written debian/ and spec files: two packaging formats to maintain.
   Rejected.

## Design

### Package contents

- `/usr/share/oposs-spamham-zimbra/ch_oetiker_report_spamham.zip`
- `/usr/share/oposs-spamham-zimbra/oetikerch-zimlet-report-spamham.zip`
- `/usr/share/doc/oposs-spamham-zimbra/` README, INSTALL, copyright.
- `/etc/oposs-spamham-zimbra/` directory (empty in the package).

### postinstall (deb `configure`, rpm `%post`)

Never fails the install; a step that does not work prints the command to run
by hand. Silent on `abort-*`.

1. No Zimbra on the host: print the manual steps, exit 0.
2. List deployed zimlets (`zmzimletctl listZimlets`); without a complete
   listing deploy nothing and print the steps.
3. Per zimlet: `zmzimletctl deploy`. If the zimlet was not in LDAP before,
   remove it from COS `default` again (deploy adds it there).
4. Per zimlet: if `/etc/oposs-spamham-zimbra/<zimlet>.xml` exists, run
   `zmzimletctl configure` with it right after the deploy. This keeps the
   report address across releases whose config template version rises.
5. `zmprov fc zimlet`.
6. Print the next steps: write the config files (or `zmzimletctl configure`),
   enable the zimlets per COS, set `zimbraCustomMimeHeaderNameAllowed`
   (`X-ZSR-Type`, `X-ZSR-Domain`, `X-ZSR-Server`).

### Settings asked at install

Decided with the user: the installation asks for the settings that go into
the XML files.

- Asked: report address (`reportAddress`, required), team name
  (`reportTeam`, optional), server name (`serverName`, optional, empty =
  host name). Asked once; both zimlet files get the same values. All other
  properties keep their template value or the value already in the file.
- .deb: debconf (`packaging/debian/templates`, `packaging/debian/config`).
  The config script takes its defaults from the existing files in
  `/etc/oposs-spamham-zimbra/`, so the files stay the source of truth.
  Values can be preseeded (`debconf-set-selections`, the oposs.packages
  role's `debconf`). Not asked again on upgrade; `dpkg-reconfigure
  oposs-spamham-zimbra` asks again.
- .rpm: rpm scriptlets cannot ask. Both packages ship
  `/usr/sbin/oposs-spamham-setup`, which asks the same three questions on
  the terminal, writes both files and applies them when Zimbra is present.
  The rpm postinstall prints that command when no file exists yet.
- File writer (shared shell/awk library in the package): renders each file
  from the shipped `config_template.xml` of that zimlet (so name and config
  version are current), keeps the value of every property already in the
  existing file, then sets the answered values. Values are XML-escaped.
- Empty report address: no file is written, postinstall warns; the zimlet
  stays without address (deployed, in no COS on first install).
- deb purge removes the two files and the debconf answers.

### preremove (deb `remove`, rpm erase only)

Undeploy both zimlets and remove them from `zimbraZimletAvailableZimlets` of
every COS and account (same approach as `zimlet-outofoffice`). Never blocks
the removal; prints commands on failure. `/etc/oposs-spamham-zimbra/` files
stay (they belong to the admin).

### Build

- `make` targets keep building both zips into `dist/`.
- New `make package` (or `packaging/build-packages.sh`) runs nfpm in podman
  with `--cpus=4`, VERSION from the environment or `git describe`.
- Release workflows build the packages and attach them; `repo-infra.json`
  gets `gitea_packages` and the new `release_assets`, version_files point
  at the renamed XMLs.

### Branding

- Classic: footer row in the dialog under the text, small and muted:
  link `OETIKER+PARTNER` + ` · v` + version from the zimlet's XML
  (`this.xmlObj().version` or equivalent).
- Modern: the same row in the dialog content; version from the zimlet
  context/meta if available, else injected at build time from
  `modern/package.json`.
- Link `href="https://www.oetiker.ch" target="_blank" rel="noopener"`.
- Text is not translated (a brand); no new properties keys needed beyond
  what the layout requires.

### Docs

- README: install from the package registry, config file, COS, headers;
  manual zip deploy stays as an alternative.
- `docs/INSTALL.md`, shipped in the package.
- CHANGES.md under Unreleased: rename (breaking for existing installs: new
  zimlets, old ones must be undeployed by hand), package, branding.
- Screenshot `docs/dialog-classic.png` updated with example addresses only.

## Left to the builder

- Exact markup and CSS of the footer in both clients.
- How the Modern zimlet reads its version.
- Whether the release build uses repo-infra's `release-build-local.yml`
  path with a packaging step, matching `zimlet-outofoffice`.
- Tests: ES3 check still covers the Classic JS; tests updated for the new
  names, a test for the footer and for the packaging script layout.
