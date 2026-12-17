# zimlet-spamham

[![CI](https://github.com/oposs/zimlet-spamham/actions/workflows/ci.yml/badge.svg)](https://github.com/oposs/zimlet-spamham/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/oposs/zimlet-spamham)](https://github.com/oposs/zimlet-spamham/releases/latest)

"Send SPAM|HAM" for the Zimbra web clients (tested on Zimbra 10.1.21 and on Modern UI 5.0 of 10.1.23): a
toolbar button in the Classic client and an item in the "More" menu of the
Modern client.

![The dialog in the Classic client, for a mail in Junk](docs/dialog-classic.png)

A click opens a dialog that names the recipient and offers "Headers only"
or "Whole mail" (default); its last line reads "OP · v<version>", with
"OP" linked to https://www.oetiker.ch. Every selected mail is then sent to a
configured anti-spam address, one report per mail:

- Mail in Junk is reported as HAM (false positive). A copy with the spam
  markers removed is stored in the Inbox and the original goes to Trash.
  A mail without markers is moved to the Inbox as it is.
- Mail in any other own folder is reported as SPAM and moved to Junk.
- Sent mail, drafts and mail in shared folders are skipped. Of a selected
  conversation, only the open message (else the newest one outside Trash,
  Sent and Drafts) is reported.

The report has the subject `[SPAM Report Full] <server> <account>`;
`SPAM` or `HAM` by direction, `Full` or `Header` by the content chosen in the
dialog. It carries the headers `X-ZSR-Type`, `X-ZSR-Domain` and
`X-ZSR-Server`, and a body in the format of Zimbra's own spam training
report (`Classified-As: spam|ham`, `Report-Content: full|headers`). The
reported mail is attached as `message/rfc822`; with "Headers only" it keeps
its original headers and its content is replaced by one line of text.

Texts are in English and German, chosen by the language of the web client.

The two clients need two zimlets:

| Client | Zimlet | Package |
|---|---|---|
| Classic | `ch_oetiker_report_spamham` | `ch_oetiker_report_spamham.zip` |
| Modern | `oetikerch-zimlet-report-spamham` | `oetikerch-zimlet-report-spamham.zip` |

## Install

Install the package `oposs-spamham-zimbra` on the Zimbra mailbox server.
It deploys both zimlets (`ch_oetiker_report_spamham` for Classic,
`oetikerch-zimlet-report-spamham` for Modern) and applies the report
settings after every upgrade.

Debian and Ubuntu (the installation asks for the report address, the team
name and the server name):

```sh
sudo install -d -m 0755 /etc/apt/keyrings
sudo curl -fsSL -o /etc/apt/keyrings/gitea-oposs.asc https://gitea.oetiker.ch/api/packages/oposs/debian/repository.key
echo "deb [signed-by=/etc/apt/keyrings/gitea-oposs.asc] https://gitea.oetiker.ch/api/packages/oposs/debian stable main" | sudo tee /etc/apt/sources.list.d/oposs.list
sudo apt update && sudo apt install oposs-spamham-zimbra
```

RHEL, Rocky and Alma (`oposs-spamham-setup` asks the same questions):

```sh
sudo curl -fsSL -o /etc/yum.repos.d/oposs.repo https://gitea.oetiker.ch/api/packages/oposs/rpm.repo
sudo dnf install oposs-spamham-zimbra
sudo oposs-spamham-setup
```

Then allow the report headers once and enable the zimlets per COS, as
`zimbra`:

```sh
zmprov mcf +zimbraCustomMimeHeaderNameAllowed X-ZSR-Type +zimbraCustomMimeHeaderNameAllowed X-ZSR-Domain +zimbraCustomMimeHeaderNameAllowed X-ZSR-Server
zmprov mc <cos> +zimbraZimletAvailableZimlets +ch_oetiker_report_spamham +zimbraZimletAvailableZimlets +oetikerch-zimlet-report-spamham
zmprov fc zimlet
```

Users see the zimlets after reloading the web client (Ctrl+Shift+R).
`sudo oposs-spamham-setup` changes the settings later; they are kept in
`/etc/oposs-spamham-zimbra/`.

[docs/INSTALL.md](docs/INSTALL.md) covers unattended installation, the
other settings, multi-server removal and the switch from the old zimlet
names. The .deb, .rpm and the zips are also on the
[releases page](https://github.com/oposs/zimlet-spamham/releases/latest);
to deploy the zips without the package, see Deploy by hand below.

## Build

Node 24 and pnpm 11 for the Modern zimlet (`modern/mise.toml` pins them for
[mise](https://mise.jdx.dev/)); the zips land in `dist/`:

    make test classic modern

`make package` builds the .deb and .rpm with nfpm in podman.

[docs/maintainer-notes.md](docs/maintainer-notes.md) explains the build of
the Modern zimlet and why the Classic files stay ES3.

## Prerequisites on the server

Allow the report headers once per server, otherwise `SendMsgRequest`
fails with `header 'X-ZSR-Type' not allowed`:

    zmprov mcf +zimbraCustomMimeHeaderNameAllowed X-ZSR-Type \
               +zimbraCustomMimeHeaderNameAllowed X-ZSR-Domain \
               +zimbraCustomMimeHeaderNameAllowed X-ZSR-Server
    zmprov fc config

To make this button the only way to report, leave Zimbra's own training
addresses empty; otherwise its Junk / Not Junk actions forward mail too:

    zmprov gcf zimbraSpamIsSpamAccount zimbraSpamIsNotSpamAccount

The HAM copy goes through `/service/upload`, which is limited by
`zimbraFileUploadMaxSize`. When the upload is refused, the original is
moved to the Inbox unchanged and the status message says so.

## Deploy by hand

`zmzimletctl deploy` also enables the zimlet in COS `default`. Remove it
there and enable it in the COS that should have it:

    zmzimletctl deploy <zimlet>.zip
    zmprov mc default -zimbraZimletAvailableZimlets +<zimlet>
    zmprov mc <cos> +zimbraZimletAvailableZimlets +<zimlet>
    zmprov fc cos; zmprov fc zimlet

A `zimbraZimletAvailableZimlets` value on an account replaces the whole COS
list, so enable zimlets per COS, not per account. Users reload the web
client (Ctrl+Shift+R) to see the change.

## Configure

The zimlets ship without a report address; set `reportAddress` (or
`reportByDomain`) before use. With the package, edit the files in
`/etc/oposs-spamham-zimbra/` instead (see docs/INSTALL.md). The configuration is stored per zimlet name;
configure both zimlets with the same values:

    zmzimletctl getConfigTemplate <zimlet>.zip > config_template.xml
    # edit config_template.xml
    zmzimletctl configure config_template.xml
    zmprov fc zimlet

| Property | Default | Meaning |
|---|---|---|
| `reportAddress` | empty, must be configured | Recipient of the reports |
| `reportTeam` | empty | Recipient name shown in the dialog; when empty, the dialog names only the address |
| `reportByDomain` | empty | Recipient per mail domain, see below |
| `serverName` | empty (host name of the web client) | Server name written into the report |
| `hamStripHeaders` | `X-Spam-Flag,X-Spam-Status,…` | Headers removed from the HAM copy |
| `hamStripSubject` | three SPAM subject patterns | Regexes, one per line, removed from the subject of the HAM copy |

`reportByDomain` holds one line per mail domain:
`<domain> <address> [team name]`. An account of a listed domain reports to
that address and sees that team name (`reportTeam` when the line has none);
all other accounts use `reportAddress` and `reportTeam`:

    <property name="reportByDomain">example.org abuse@example.org Example Abuse Desk
    example.com spam@example.com</property>

An invalid `reportByDomain` line or `hamStripSubject` pattern, or an
account without a report address, aborts the click with an error message;
nothing is sent.

`zmzimletctl deploy` replaces a stored configuration only when the version
in `config_template.xml` is higher than the stored one. That version is
raised only when the shipped properties change (`test/template.test.js`);
after such an upgrade configure the values again.

## Remove

With the package: `apt remove` or `dnf remove`. By hand:

    zmzimletctl undeploy ch_oetiker_report_spamham
    zmzimletctl undeploy oetikerch-zimlet-report-spamham

## License

MIT, see [LICENSE](LICENSE).
