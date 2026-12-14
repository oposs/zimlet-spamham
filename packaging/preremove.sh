#!/bin/sh
# Undeploys both zimlets when the package is removed (not on upgrade):
#   deb prerm:   $1 = remove (upgrade, failed-upgrade, deconfigure: nothing)
#   rpm %preun:  $1 = 0 on erase (1 on upgrade: nothing)
#
# zmzimletctl undeploy removes the LDAP entry (for all servers; see
# SPAMHAM_KEEP_ZIMLETS below) but leaves the
# zimlets in the zimbraZimletAvailableZimlets lists of COS and accounts, so
# those values are removed as well; a later install would otherwise find the
# zimlets enabled again. Never blocks the removal: a step that fails prints
# the commands to run by hand. The settings files in $SPAMHAM_ETC stay
# (removed on purge, see postremove.sh).
case "${1:-}" in
    remove|0) ;;
    *) exit 0 ;;
esac

ZIMBRA_HOME="${ZIMBRA_HOME:-/opt/zimbra}"
ZIMLETS="ch_oetiker_report_spamham oetikerch-zimlet-report-spamham"

[ -x "$ZIMBRA_HOME/bin/zmzimletctl" ] && id zimbra >/dev/null 2>&1 || exit 0

# Undeploying acts on LDAP, for every mailbox server. When another server
# keeps the package, SPAMHAM_KEEP_ZIMLETS=1 leaves the zimlets deployed.
if [ "${SPAMHAM_KEEP_ZIMLETS:-}" = 1 ]; then
    echo "oposs-spamham-zimbra: SPAMHAM_KEEP_ZIMLETS=1, the zimlets stay deployed. Once no server has the package, run as zimbra:" >&2
    for name in $ZIMLETS; do
        echo "  zmzimletctl undeploy $name" >&2
    done
    exit 0
fi

# LDAP search as the zimbra user: ldap_search <filter> <attr>...
# The password goes to ldapsearch on stdin, not on its command line.
ldap_search() {
    su - zimbra -c ". '$ZIMBRA_HOME/bin/zmshutil' || exit 90
        zmsetvars || exit 90
        printf %s \"\$zimbra_ldap_password\" |
            ldapsearch -x -LLL -o ldif-wrap=no -o nettimeout=10 -l 30 \
                -H \"\$ldap_url\" -D \"\$zimbra_ldap_userdn\" -y /dev/stdin -b '' \"\$@\"" sh "$@"
}

# Removes the zimlets from the zimbraZimletAvailableZimlets lists of every COS
# and account (values +name, -name, !name); never fails.
remove_zimlet_settings() {
    filter="(|$(for name in $ZIMLETS; do printf '(zimbraZimletAvailableZimlets=*%s)' "$name"; done))"
    if ! entries="$(ldap_search "$filter" zimbraId objectClass zimbraZimletAvailableZimlets 2>&1)"; then
        echo "oposs-spamham-zimbra: could not search COS and account zimlet lists; remove $ZIMLETS from zimbraZimletAvailableZimlets by hand" >&2
        return 0
    fi
    # One zmprov command per value: "mc|ma <zimbraId> -zimbraZimletAvailableZimlets <value>".
    cmds="$(printf '%s\n\n' "$entries" | awk -v names="$ZIMLETS" '
        BEGIN { n = split(names, z, " ") }
        /^zimbraId: / { id = $2 }
        /^objectClass: zimbraCOS$/ { cmd = "mc" }
        /^objectClass: zimbraAccount$/ { if (cmd == "") cmd = "ma" }
        /^zimbraZimletAvailableZimlets: / {
            v = $2
            for (i = 1; i <= n; i++) if (substr(v, 2) == z[i]) vals[++m] = v
        }
        /^$/ {
            if (id != "" && cmd != "") for (j = 1; j <= m; j++) print cmd, id, "-zimbraZimletAvailableZimlets", vals[j]
            id = ""; cmd = ""; m = 0
        }')"
    [ -n "$cmds" ] || return 0
    # Through mailboxd, not zmprov -l: a direct LDAP write leaves mailboxd's
    # cached copy, and the next zmprov ma/mc through mailboxd wrote the old
    # list back (10.1.21).
    if printf '%s\n' "$cmds" | su - zimbra -c 'zmprov' >/dev/null 2>&1; then
        n="$(printf '%s\n' "$cmds" | awk '{ print $2 }' | sort -u | wc -l)"
        echo "oposs-spamham-zimbra: zimlets removed from zimbraZimletAvailableZimlets of $n COS/accounts."
    else
        echo "oposs-spamham-zimbra: could not remove the zimlets from COS and account lists; run as zimbra:" >&2
        printf '%s\n' "$cmds" | sed 's/^/  zmprov /' >&2
    fi
}

in_ldap="$(su - zimbra -c 'zmzimletctl listZimlets' 2>/dev/null |
    awk '/^Installed Zimlets in LDAP:/ { s = 1; next } /^[^ \t]/ { s = 0 } s { print $1 }')"
for name in $ZIMLETS; do
    printf '%s\n' "$in_ldap" | grep -qx "$name" || continue
    if su - zimbra -c "zmzimletctl undeploy $name" >/dev/null 2>&1; then
        echo "oposs-spamham-zimbra: zimlet $name undeployed."
    else
        echo "oposs-spamham-zimbra: could not undeploy zimlet $name; run: su - zimbra -c 'zmzimletctl undeploy $name'" >&2
    fi
done
remove_zimlet_settings
exit 0
