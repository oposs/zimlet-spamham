# Runs pnpm with the Node and pnpm versions of modern/mise.toml; CI passes
# RUN= and provides both itself.
RUN ?= mise exec --

.PHONY: test classic modern package clean

CLASSIC_FILES = classic/ch_oetiker_report_spamham.xml classic/config_template.xml \
	classic/ch_oetiker_report_spamham.js core/zsr-core.js \
	classic/ch_oetiker_report_spamham.properties classic/ch_oetiker_report_spamham_de.properties \
	classic/ch_oetiker_report_spamham.css classic/report.png

MODERN_JS = modern/build/index.js
MODERN_SRC = $(shell find modern/src -type f) core/zsr-core.js modern/package.json modern/zimlet.config.js
MODERN_FILES = modern/oetikerch-zimlet-report-spamham.xml modern/config_template.xml \
	$(MODERN_JS) \
	modern/oetikerch-zimlet-report-spamham.properties modern/oetikerch-zimlet-report-spamham_de.properties

test:
	node --test 'test/*.test.js'

classic: dist/ch_oetiker_report_spamham.zip

modern: dist/oetikerch-zimlet-report-spamham.zip

dist/ch_oetiker_report_spamham.zip: $(CLASSIC_FILES)
	mkdir -p dist
	rm -f $@
	zip -j $@ $(CLASSIC_FILES)

# The Modern zimlet is a zimlet-cli project (Node 24 and pnpm via
# modern/mise.toml).
# Its zip carries our own XML and config_template.xml: `zimlet package`
# writes a descriptor without the config template.
modern/node_modules: modern/package.json modern/pnpm-lock.yaml
	cd modern && $(RUN) pnpm install --frozen-lockfile
	touch $@

$(MODERN_JS): $(MODERN_SRC) modern/node_modules
	cd modern && $(RUN) pnpm build

dist/oetikerch-zimlet-report-spamham.zip: $(MODERN_FILES)
	mkdir -p dist
	rm -f $@
	zip -j $@ $(MODERN_FILES)

clean:
	rm -rf dist build modern/build

# .deb and .rpm of oposs-spamham-zimbra (nfpm in podman), see packaging/.
package: classic modern
	packaging/build-packages.sh
