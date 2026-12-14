# shellcheck shell=sh
# Settings files of the Send SPAM|HAM zimlets, sourced by the maintainer
# scripts and by oposs-spamham-setup. POSIX sh and awk (mawk works).
#
#   spamham_read FILE PROPERTY
#       Prints the value of PROPERTY in FILE, without a trailing newline;
#       nothing when the file or the property is missing.
#   spamham_write TEMPLATE FILE ADDRESS TEAM SERVER
#       Writes FILE (mode 0644) from TEMPLATE, the zimlet's shipped
#       config_template.xml, so the zimlet name and config version are the
#       current ones. Every property keeps the value it has in the existing
#       FILE; reportAddress, reportTeam and serverName get the given values.

# shellcheck disable=SC2034 # used by the scripts that source this file
SPAMHAM_ZIMLETS="ch_oetiker_report_spamham oetikerch-zimlet-report-spamham"

# Values travel through ENVIRON, not -v, so backslashes stay as they are.
# A missing property reads as "\001".
_spamham_awk='
function slurp(f,   s, line, n) {
    s = ""; n = 0
    while ((getline line < f) > 0) { s = s (n++ ? "\n" : "") line }
    close(f)
    return s
}
function prop(s, name,   open, i, rest, j) {
    open = "<property name=\"" name "\">"
    i = index(s, open)
    if (i == 0) return "\001"
    rest = substr(s, i + length(open))
    j = index(rest, "</property>")
    if (j == 0) return "\001"
    return substr(rest, 1, j - 1)
}
function esc(v) {
    gsub(/&/, "\\&amp;", v); gsub(/</, "\\&lt;", v)
    gsub(/>/, "\\&gt;", v); gsub(/"/, "\\&quot;", v)
    return v
}
function unesc(v) {
    gsub(/&lt;/, "<", v); gsub(/&gt;/, ">", v)
    gsub(/&quot;/, "\"", v); gsub(/&amp;/, "\\&", v)
    return v
}
'

spamham_read() {
    [ -r "$1" ] || return 0
    F="$1" P="$2" awk "$_spamham_awk"'
BEGIN {
    v = prop(slurp(ENVIRON["F"]), ENVIRON["P"])
    if (v != "\001") printf "%s", unesc(v)
}'
}

spamham_write() {
    _spamham_tmp="$2.new.$$"
    if ! T="$1" F="$2" A="$3" B="$4" C="$5" awk "$_spamham_awk"'
BEGIN {
    t = slurp(ENVIRON["T"])
    if (t == "") exit 1
    old = ""
    if ((getline line < ENVIRON["F"]) > 0) { close(ENVIRON["F"]); old = slurp(ENVIRON["F"]) }
    set["reportAddress"] = esc(ENVIRON["A"])
    set["reportTeam"] = esc(ENVIRON["B"])
    set["serverName"] = esc(ENVIRON["C"])
    key = "<property name=\""
    out = ""; rest = t
    while ((i = index(rest, key)) > 0) {
        out = out substr(rest, 1, i - 1)
        rest = substr(rest, i)
        q = index(substr(rest, length(key) + 1), "\"")
        name = substr(rest, length(key) + 1, q - 1)
        open = key name "\">"
        j = index(rest, "</property>")
        if (j == 0) exit 1
        val = substr(rest, length(open) + 1, j - length(open) - 1)
        if (name in set) val = set[name]
        else if (old != "") { o = prop(old, name); if (o != "\001") val = o }
        out = out open val "</property>"
        rest = substr(rest, j + length("</property>"))
    }
    printf "%s\n", out rest
}' > "$_spamham_tmp"; then
        rm -f "$_spamham_tmp"
        return 1
    fi
    chmod 0644 "$_spamham_tmp" && mv -f "$_spamham_tmp" "$2"
}
