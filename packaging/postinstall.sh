#!/bin/sh
# Writes the settings files from the debconf answers (deb), deploys both
# zimlets, applies the settings files and prints the remaining steps. Never
# fails the package installation: a step that does not work prints the
# command to run by hand instead. Silent when dpkg calls it after a refused
# removal (abort-*).
#
# A zimlet that is new in LDAP is taken out of COS "default" again, where
# zmzimletctl deploy enables every newly deployed zimlet: the admin chooses
# the COS. A redeploy (upgrade) leaves COS and account settings alone.
#
# A settings file in $SPAMHAM_ETC is applied right after each deploy: a
# release with a higher config template version replaces the stored
# configuration on deploy, and this puts the admin's values back.
case "${1:-}" in abort-*) exit 0 ;; esac

ZIMBRA_HOME="${ZIMBRA_HOME:-/opt/zimbra}"
SPAMHAM_SHARE="${SPAMHAM_SHARE:-/usr/share/oposs-spamham-zimbra}"
SPAMHAM_ETC="${SPAMHAM_ETC:-/etc/oposs-spamham-zimbra}"
DEBCONF_CONFMODULE="${DEBCONF_CONFMODULE:-/usr/share/debconf/confmodule}"
DOC=/usr/share/doc/oposs-spamham-zimbra/INSTALL.md

. "$SPAMHAM_SHARE/spamham-lib.sh"

# debconf answers (deb only). Read them all before printing anything: once
# the confmodule is loaded, stdout belongs to debconf until db_stop.
asked=
if [ -n "${DPKG_MAINTSCRIPT_PACKAGE:-}" ] && [ -r "$DEBCONF_CONFMODULE" ]; then
    . "$DEBCONF_CONFMODULE"
    db_get oposs-spamham-zimbra/report_address; address="$RET"
    db_get oposs-spamham-zimbra/report_team; team="$RET"
    db_get oposs-spamham-zimbra/server_name; server="$RET"
    db_stop
    asked=1
fi

echo "oposs-spamham-zimbra installed."

if [ -n "$asked" ]; then
    if [ -n "$address" ]; then
        for name in $SPAMHAM_ZIMLETS; do
            spamham_write "$SPAMHAM_SHARE/templates/$name.xml" "$SPAMHAM_ETC/$name.xml" \
                "$address" "$team" "$server" ||
                echo "Could not write $SPAMHAM_ETC/$name.xml; run oposs-spamham-setup."
        done
    else
        echo "No report address given; run oposs-spamham-setup to set it."
    fi
elif [ ! -f "$SPAMHAM_ETC/ch_oetiker_report_spamham.xml" ]; then
    echo "Run oposs-spamham-setup to set the report address."
fi

manual_deploy() {
    cat <<MSG
Deploy the zimlets by hand once Zimbra is running:
  for z in $SPAMHAM_SHARE/*.zip; do su - zimbra -c "zmzimletctl deploy \$z"; done
  for f in $SPAMHAM_ETC/*.xml; do su - zimbra -c "zmzimletctl configure \$f"; done
If a zimlet was not deployed before, zmzimletctl enabled it in COS default.
Take it out there unless all users of COS default should get it:
  for z in $SPAMHAM_ZIMLETS; do su - zimbra -c "zmprov mc default -zimbraZimletAvailableZimlets +\$z"; done
MSG
}

next_steps() {
    cat <<MSG

Next steps (see $DOC):
  allow the report headers (once per installation):
    su - zimbra -c 'zmprov mcf +zimbraCustomMimeHeaderNameAllowed X-ZSR-Type +zimbraCustomMimeHeaderNameAllowed X-ZSR-Domain +zimbraCustomMimeHeaderNameAllowed X-ZSR-Server'
  enable the zimlets per COS:
    su - zimbra -c 'zmprov mc <cos> +zimbraZimletAvailableZimlets +ch_oetiker_report_spamham +zimbraZimletAvailableZimlets +oetikerch-zimlet-report-spamham'
  change the report settings later: oposs-spamham-setup
MSG
}

# Applies $SPAMHAM_ETC/<name>.xml when it is the configuration of <name>.
apply_config() {
    file="$SPAMHAM_ETC/$1.xml"
    [ -f "$file" ] || return 0
    if ! grep -q "<zimletConfig name=\"$1\"" "$file"; then
        echo "$file: zimletConfig name is not $1; not applied."
    elif ! su - zimbra -c "zmzimletctl configure $file" >/dev/null 2>&1; then
        echo "Could not apply $file; run: su - zimbra -c 'zmzimletctl configure $file'"
    fi
}

if [ ! -x "$ZIMBRA_HOME/bin/zmzimletctl" ] || ! id zimbra >/dev/null 2>&1; then
    echo "No Zimbra installation found; zimlets not deployed."
    manual_deploy
    exit 0
fi

# Without a complete listing an upgrade cannot be told from a first deploy,
# and a deploy here could take zimlets the admin enabled out of COS default.
if ! listing="$(su - zimbra -c 'zmzimletctl listZimlets' 2>/dev/null)" ||
    ! printf '%s\n' "$listing" | grep -q '^Installed Zimlets in LDAP:'; then
    echo "Could not list the deployed zimlets (is Zimbra running?); zimlets not deployed."
    manual_deploy
    next_steps
    exit 0
fi
in_ldap="$(printf '%s\n' "$listing" |
    awk '/^Installed Zimlets in LDAP:/ { s = 1; next } /^[^ \t]/ { s = 0 } s { print $1 }')"

failed=
for name in $SPAMHAM_ZIMLETS; do
    if ! su - zimbra -c "zmzimletctl deploy $SPAMHAM_SHARE/$name.zip" >/dev/null 2>&1; then
        echo "Could not deploy zimlet $name (is Zimbra running?)."
        failed=1
        continue
    fi
    if printf '%s\n' "$in_ldap" | grep -qx "$name"; then
        echo "Zimlet $name updated; COS and account settings unchanged."
    elif su - zimbra -c "zmprov mc default -zimbraZimletAvailableZimlets +$name" >/dev/null 2>&1; then
        echo "Zimlet $name deployed; enabled in no COS yet."
    else
        echo "Zimlet $name deployed and enabled in COS default; could not disable it, run:"
        echo "  su - zimbra -c 'zmprov mc default -zimbraZimletAvailableZimlets +$name'"
    fi
    apply_config "$name"
done
[ -z "$failed" ] || manual_deploy
su - zimbra -c 'zmprov fc zimlet' >/dev/null 2>&1 || true
next_steps
exit 0
