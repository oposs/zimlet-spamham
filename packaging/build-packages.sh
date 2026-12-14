#!/bin/bash
# Builds dist/oposs-spamham-zimbra_*_all.deb and dist/oposs-spamham-zimbra-*.noarch.rpm
# with nfpm in podman. Needs both zimlet zips (make classic modern) and
# docs/INSTALL.md; fails if one is missing.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
ZIMLETS="dist/ch_oetiker_report_spamham.zip dist/oetikerch-zimlet-report-spamham.zip"
for z in $ZIMLETS; do
    [ -f "$z" ] || { echo "missing $z: run make classic modern first" >&2; exit 1; }
done

# VERSION from the environment (the release build sets it); otherwise the tag
# (v stripped); untagged: 0.0.0+<sha>.
VERSION="${VERSION:-$(git describe --tags 2>/dev/null | sed 's/^v//' || true)}"
[ -n "$VERSION" ] || VERSION="0.0.0+$(git rev-parse --short HEAD)"

rm -rf dist/stage
mkdir -p dist/stage/templates
for z in $ZIMLETS; do cp "$z" dist/stage/; done
cp classic/config_template.xml dist/stage/templates/ch_oetiker_report_spamham.xml
cp modern/config_template.xml dist/stage/templates/oetikerch-zimlet-report-spamham.xml
echo "version $VERSION"

# nfpm reads src paths relative to the working directory, the repository root.
sed 's#src: stage/#src: dist/stage/#' packaging/nfpm.yaml > dist/stage/nfpm.yaml
for fmt in deb rpm; do
    podman run --rm --cpus=4 --entrypoint nfpm \
        -v "$ROOT":/work:Z -w /work \
        -e VERSION="$VERSION" \
        docker.io/goreleaser/nfpm \
        package --config dist/stage/nfpm.yaml --packager "$fmt" --target dist/
done
ls -l dist/*.deb dist/*.rpm
