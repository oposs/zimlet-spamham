# Installation

The package `oposs-spamham-zimbra` installs the Send SPAM|HAM zimlets on a
Zimbra mailbox server: `ch_oetiker_report_spamham` for the Classic web client
and `oetikerch-zimlet-report-spamham` for the Modern web client. Run `apt`,
`dnf` and `oposs-spamham-setup` as root, `zm*` commands as the `zimbra` user.

The package contains this file as
`/usr/share/doc/oposs-spamham-zimbra/INSTALL.md`.

## Install

Debian and Ubuntu:

```sh
sudo install -d -m 0755 /etc/apt/keyrings
sudo curl -fsSL -o /etc/apt/keyrings/gitea-oposs.asc https://gitea.oetiker.ch/api/packages/oposs/debian/repository.key
echo "deb [signed-by=/etc/apt/keyrings/gitea-oposs.asc] https://gitea.oetiker.ch/api/packages/oposs/debian stable main" | sudo tee /etc/apt/sources.list.d/oposs.list
sudo apt update && sudo apt install oposs-spamham-zimbra
```

RHEL, Rocky and Alma:

```sh
sudo curl -fsSL -o /etc/yum.repos.d/oposs.repo https://gitea.oetiker.ch/api/packages/oposs/rpm.repo
sudo dnf install oposs-spamham-zimbra
sudo oposs-spamham-setup
```

The .deb and .rpm are also on the
[releases page](https://github.com/oposs/zimlet-spamham/releases/latest).

## Settings

The .deb asks three questions during the installation:

- `report_address`: Address that receives the reports, for example
  `spam@example.org`. Without it the zimlets send nothing.
- `report_team`: Team name the dialog shows next to the address (optional).
- `server_name`: Server name written into the report; empty means the host
  name of the web client (optional).

An upgrade does not ask again. `dpkg-reconfigure oposs-spamham-zimbra` asks
again. For an unattended installation, set the answers first:

```sh
echo "oposs-spamham-zimbra oposs-spamham-zimbra/report_address string spam@example.org" | sudo debconf-set-selections
```

The .rpm cannot ask during the installation; run `oposs-spamham-setup`
afterwards. It asks the same questions on both systems, shows the current
values as defaults (`-` clears an optional value), writes the files and
applies them.

The answers go to one settings file per zimlet:

- `/etc/oposs-spamham-zimbra/ch_oetiker_report_spamham.xml`
- `/etc/oposs-spamham-zimbra/oetikerch-zimlet-report-spamham.xml`

The other properties (`reportByDomain`, `hamStripHeaders`, `hamStripSubject`,
see the README) are edited in these files by hand; the questions and
`oposs-spamham-setup` keep them. Every installation and upgrade applies both
files right after deploying the zimlets. To apply a hand edit at once:

```sh
su - zimbra -c 'zmzimletctl configure /etc/oposs-spamham-zimbra/ch_oetiker_report_spamham.xml'
su - zimbra -c 'zmzimletctl configure /etc/oposs-spamham-zimbra/oetikerch-zimlet-report-spamham.xml'
su - zimbra -c 'zmprov fc zimlet'
```

## What the installation does

It deploys both zimlets with `zmzimletctl deploy` and applies the settings
files. A zimlet deployed for the first time is taken out of COS `default`
again, so no user sees it before you enable it. An upgrade leaves the COS and
account settings alone. Without a running Zimbra the package installs, deploys
nothing and prints the commands to run by hand.

## Enable

Allow the report headers once per installation:

```sh
su - zimbra -c 'zmprov mcf +zimbraCustomMimeHeaderNameAllowed X-ZSR-Type +zimbraCustomMimeHeaderNameAllowed X-ZSR-Domain +zimbraCustomMimeHeaderNameAllowed X-ZSR-Server'
```

Enable both zimlets for each COS that should have them:

```sh
su - zimbra -c 'zmprov mc <cos> +zimbraZimletAvailableZimlets +ch_oetiker_report_spamham +zimbraZimletAvailableZimlets +oetikerch-zimlet-report-spamham'
```

Users see the zimlets after reloading the web client.

## Switch from the old zimlet names

Up to 0.10.0 the zimlets were called `ch_oetiker_report_spam_ham_classic` and
`ch_oetiker_report_spam_ham_modern`. The package installs the new names next
to them; users see two Send SPAM|HAM entries until the old ones are gone.
Enable the new zimlets in the same COS as the old ones, then, as `zimbra`:

```sh
zmzimletctl undeploy ch_oetiker_report_spam_ham_classic
zmzimletctl undeploy ch_oetiker_report_spam_ham_modern
zmprov mc <cos> -zimbraZimletAvailableZimlets +ch_oetiker_report_spam_ham_classic -zimbraZimletAvailableZimlets +ch_oetiker_report_spam_ham_modern
zmprov fc zimlet
```

Run the `zmprov mc` line for every COS that listed the old zimlets
(`zmprov -l gac` lists the COS).

## Uninstall

`apt remove` or `dnf remove` undeploys both zimlets and removes them from the
zimlet lists of all COS and accounts. The settings files stay;
`apt purge` removes them and the stored answers.

Both act on all mailbox servers. To remove the package from one server
while others keep it, leave the zimlets deployed:

```sh
sudo SPAMHAM_KEEP_ZIMLETS=1 apt remove oposs-spamham-zimbra
```
