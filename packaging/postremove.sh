#!/bin/sh
# On purge (deb only) removes the settings files written at install and the
# debconf answers. A plain removal and an rpm erase keep the files.
case "${1:-}" in
    purge) ;;
    *) exit 0 ;;
esac

SPAMHAM_ETC="${SPAMHAM_ETC:-/etc/oposs-spamham-zimbra}"
DEBCONF_CONFMODULE="${DEBCONF_CONFMODULE:-/usr/share/debconf/confmodule}"

for name in ch_oetiker_report_spamham oetikerch-zimlet-report-spamham; do
    rm -f "$SPAMHAM_ETC/$name.xml"
done
if [ -r "$DEBCONF_CONFMODULE" ]; then
    . "$DEBCONF_CONFMODULE"
    db_purge
fi
exit 0
