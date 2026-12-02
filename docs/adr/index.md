# Architecture Decision Records

ADRs document key technical decisions made during StorePredict development.

| ADR | Title | Status | Date |
|-----|-------|--------|------|
| [001](001-nicegui-framework.md) | Use NiceGUI for web framework | Superseded by 089 | 2026-02-18 |
| [002](002-drr-csv-reference.md) | DRR ratios from CSV, not hardcoded | Accepted | 2026-02-18 |
| [003](003-alias-not-fuzzy-matching.md) | Column alias dictionaries, not fuzzy matching | Accepted | 2026-02-18 |
| [004](004-dataframe-not-dataclass.md) | DataFrame as pipeline data format, not dataclass | Accepted | 2026-02-18 |
| [005](005-conservative-drr.md) | Most conservative DRR for multi-workload VMs | Accepted | 2026-02-18 |
| [006](006-no-mocks-testing.md) | Real objects and sample data for tests, no mocks | Accepted | 2026-02-18 |
| [007](007-aggrid-vm-table.md) | AG Grid for VM review table | Superseded by 089 | 2026-02-18 |
| [008](008-session-storage-split.md) | Tab storage for data, user storage for preferences | Superseded by 089 | 2026-02-18 |
| [009](009-dialog-multi-workload.md) | Dialog for multi-workload assignment | Accepted | 2026-02-18 |
| [010](010-nicegui-3x.md) | Target NiceGUI 3.x, not 2.x | Superseded by 089 | 2026-02-19 |
| [011](011-substring-matching.md) | Substring matching for VM classification | Accepted | 2026-02-19 |
| [012](012-priority-ordered-rules.md) | Priority-ordered rule registry with first-match-wins | Accepted | 2026-02-19 |
| [013](013-weighted-average-drr.md) | Weighted average DRR, not simple mean | Accepted | 2026-02-19 |
| [014](014-drr-guard.md) | DRR guard with max(drr, 0.1) | Accepted | 2026-02-19 |
| [015](015-canonical-dataframe-schema.md) | Canonical DataFrame schema (9 columns) | Accepted | 2026-02-19 |
| [016](016-template-filter-orchestrator.md) | Template VM filtering at orchestrator level | Accepted | 2026-02-19 |
| [017](017-rvtools-mb-as-mib.md) | RVTools "MB" values treated as MiB, no conversion | Accepted | 2026-02-19 |
| [018](018-openpyxl-read-only-detection.md) | openpyxl read_only mode for format detection | Accepted | 2026-02-19 |
| [019](019-shared-liveoptics-helper.md) | Shared _build_liveoptics_df helper (DRY) | Accepted | 2026-02-19 |
| [020](020-dark-mode-user-storage.md) | Dark mode in app.storage.user (per-user) | Superseded by 089 | 2026-02-19 |
| [021](021-dual-workload-edit.md) | Dual workload edit mechanism (dropdown + dialog) | Accepted | 2026-02-19 |
| [022](022-stats-clear-rebuild.md) | Stats container clear-and-rebuild pattern | Superseded by 089 | 2026-02-19 |
| [023](023-page-routes-side-effects.md) | Page routes via module import side-effects | Superseded by 089 | 2026-02-19 |
| [024](024-workload-dialog-props.md) | WorkloadDialog persistent + use-chips props | Superseded by 089 | 2026-02-19 |
| [025](025-reportlab-platypus.md) | PDF with ReportLab Platypus, not WeasyPrint | Superseded by 089 | 2026-02-19 |
| [026](026-vera-ttf-fonts.md) | Vera TTF fonts for French characters | Superseded by 089 | 2026-02-19 |
| [027](027-pdf-in-memory-bytesio.md) | PDF in-memory via BytesIO, no temp files | Superseded by 089 | 2026-02-19 |
| [028](028-ui-table-report-page.md) | ui.table for report page, not AG Grid | Superseded by 089 | 2026-02-19 |
| [029](029-three-layer-architecture.md) | Three-layer architecture (pipeline → services → ui) | Accepted | 2026-02-19 |
| [030](030-docker-single-container.md) | Docker Compose single-container deployment | Superseded by 089 | 2026-02-19 |
| [031](031-magic-byte-validation.md) | Server-side file validation with magic bytes | Superseded by 089 | 2026-02-19 |
| [032](032-log-sanitization.md) | Log sanitization — never log DataFrame contents | Superseded by 089 | 2026-02-19 |
| [033](033-context-manager-layout.md) | Context manager for shared layout | Superseded by 089 | 2026-02-19 |
| [034](034-sap-word-boundary.md) | SAP word boundary pattern (exception to substring matching) | Accepted | 2026-02-19 |
| [035](035-postgres-mysql-before-sql.md) | PostgreSQL/MySQL rules before generic SQL | Accepted | 2026-02-19 |
| [036](036-citrix-full-clone-default.md) | Citrix VMs default to Full Clone (DRR=8) | Accepted | 2026-02-19 |
| [037](037-fortinet-os-field-detection.md) | FortiNet detection via OS field | Accepted | 2026-02-19 |
| [038](038-mkdocs-material.md) | MkDocs with Material theme for documentation | Accepted | 2026-02-19 |
| [039](039-uv-package-manager.md) | uv for Python package management | Superseded by 089 | 2026-02-19 |
| [040](040-pyproject-single-config.md) | pyproject.toml as single configuration file | Superseded by 089 | 2026-02-19 |
| [041](041-strict-mypy-type-checking.md) | Strict mypy with TYPE_CHECKING guards | Superseded by 089 | 2026-02-19 |
| [042](042-web-server-content-included-default.md) | Web servers default to content included (DRR=5) | Accepted | 2026-02-19 |
| [043](043-i18n-architecture-t-wrapper-yaml.md) | i18n architecture — per-call locale via t() wrapper with YAML files | Accepted | 2026-02-20 |
| [044](044-language-switch-page-reload.md) | Language switch via full page reload | Superseded by 089 | 2026-02-20 |
| [045](045-echart-for-web-charts.md) | ECharts (NiceGUI ui.echart) for interactive web charts | Superseded by 089 | 2026-02-20 |
| [046](046-pdf-charts-page-two.md) | PDF charts on a dedicated second page | Superseded by 089 | 2026-02-20 |
| [047](047-sankey-reportlab-strategy.md) | matplotlib for Sankey diagram in PDF | Superseded by 089 | 2026-02-20 |
| [048](048-aggrid-community-detail-bar.md) | AG Grid Community constraint — detail bar instead of master-detail | Superseded by 089 | 2026-02-20 |
| [049](049-aggrid-event-args-filter.md) | AG Grid v34 circular context — event args filter | Superseded by 089 | 2026-02-20 |
| [050](050-click-zoom-vs-reclassify.md) | Row click = inspect (zoom), bulk button = reclassify | Accepted | 2026-02-20 |
| [051](051-llm-rule-suggestion-loop.md) | LLM → keyword extraction → rule suggestion feedback loop | Superseded by 089 | 2026-02-20 |
| [052](052-storage-model-flat-drr-override.md) | Flat DRR override for non-PowerStore storage models | Accepted | 2026-02-20 |
| [053](053-app-level-drr-as-csv-variants.md) | Application-level DRR degradation as CSV subcategory variants | Accepted | 2026-02-20 |
| [054](054-llm-toggle-session-scoped.md) | AI classification toggle is per-session, not a server restart | Superseded by 089 | 2026-02-20 |
| [055](055-layout-engine-bfd-heuristic.md) | Multi-dimensional BFD heuristic for datastore layout engine | Accepted | 2026-02-21 |
| [056](056-three-layout-strategies.md) | Three fixed layout strategies with tunable parameters | Accepted | 2026-02-21 |
| [057](057-vmfs-not-vvol-layout.md) | VMFS datastore layout, not vVol | Accepted | 2026-02-21 |
| [058](058-isolated-vm-dedicated-datastore.md) | Dedicated datastore for mission-critical VMs | Accepted | 2026-02-21 |
| [059](059-default-iops-estimates.md) | Workload-based IOPS defaults for RVTools sizing | Accepted | 2026-02-21 |
| [060](060-stable-row-identity-via-row-index.md) | Stable AG Grid row identity via row_index integer | Superseded by 089 | 2026-02-22 |
| [061](061-health-check-pure-pipeline-module.md) | Health checks as a pure pipeline module, not a blocking pipeline stage | Accepted | 2026-02-22 |
| [062](062-compute-presets-csv.md) | Compute presets from CSV, not hardcoded | Superseded by 076 | 2026-02-22 |
| [063](063-typeddict-session-config.md) | TypedDict for NiceGUI page session config dicts | Superseded by 089 | 2026-02-22 |
| [064](064-datacenter-cluster-scope-filtering.md) | Datacenter/cluster scope filtering as a dedicated pipeline stage | Accepted | 2026-02-23 |
| [065](065-windows-desktop-os-vdi-reclassification.md) | Windows Desktop OS fallback → VDI Linked Clone | Accepted | 2026-02-23 |
| [066](066-session-persistence-zip-archive.md) | Session persistence via self-contained zip archive | Superseded by 089 | 2026-02-24 |
| [067](067-session-zip-sentinel.md) | SESSION_ZIP_SENTINEL to distinguish session archives from LiveOptics zips | Superseded by 089 | 2026-02-24 |
| [068](068-remediation-hints-hardcoded-english.md) | Remediation hints as hardcoded English strings | Accepted | 2026-02-24 |
| [069](069-concerns-export-pure-reportlab.md) | Standalone concerns export as pure ReportLab | Superseded by 089 | 2026-02-24 |
| [070](070-playwright-browsers-path-docker.md) | PLAYWRIGHT_BROWSERS_PATH for non-root Docker execution | Superseded by 089 | 2026-02-25 |
| [071](071-plotly-kaleido-pdf-charts.md) | Plotly + Kaleido for PDF charts, Playwright removed | Superseded by 089 | 2026-02-25 |
| [072](072-dark-mode-auto-detect.md) | Auto-detect OS dark mode on first visit | Accepted | 2026-02-25 |
| [073](073-open-sans-kpi-pdf-polish.md) | Open Sans fonts, KPI cards, and PDF visual polish | Superseded by 089 | 2026-02-25 |
| [074](074-open-sans-excel-chart-typography.md) | Open Sans typography in Excel export and PDF charts | Superseded by 089 | 2026-02-25 |
| [075](075-runtime-request-import-chunked-upload.md) | Runtime Request import for chunked upload endpoint | Superseded by 089 | 2026-02-26 |
| [076](076-compute-sizing-removed-presizion-redirect.md) | Remove compute sizing, redirect to PreSizion | Accepted | 2026-03-15 |
| [077](077-drr-category-split-groupby-key.md) | Composite (category, drr) groupby key for WorkloadGroupResult | Accepted | 2026-03-26 |
| [078](078-per-vm-ignore-flag.md) | Per-VM ignore flag — filter-at-the-edge pattern | Accepted | 2026-04-17 |
| [079](079-description-fallback-opt-in.md) | Classifier description fallback is opt-in per rule | Accepted | 2026-05-01 |
| [080](080-size-based-unknown-reroute.md) | Size-based reroute for unknown VMs ≥100 GiB to File / General Purpose at DRR=2.0 (2:1) | Superseded by 089 | 2026-05-01 |
| [081](081-customer-app-classification-rules.md) | Application-aware classification rules for app-named VM estates | Accepted | 2026-05-22 |
| [082](082-semantic-router-primary-classifier.md) | Semantic-router (FastEmbed) as primary classifier; regex rules demoted to overrides | Superseded by 089 | 2026-05-23 |
| [083](083-fastembed-offline-encoder.md) | FastEmbed (ONNX, BAAI/bge-small-en-v1.5) as offline embedding encoder | Superseded by 089 | 2026-05-23 |
| [084](084-retire-llm-fallback-dormant.md) | Retire LLM classification from active pipeline; keep module dormant | Superseded by 089 | 2026-05-23 |
| [085](085-curated-self-learning-exemplars.md) | Curated exemplars + in-memory same-file self-learning for semantic router | Superseded by 089 | 2026-05-23 |
| [086](086-pptx-export.md) | PowerPoint (PPTX) export | Superseded by 089 | 2026-05-23 |
| [087](087-remove-llm-tier.md) | Remove the dormant LLM classification tier | Superseded by 089 | 2026-05-24 |
| [088](088-rvtools-guest-level-capacity.md) | RVTools capacity from the guest-level view (FTT-free, mount-aware) | Accepted | 2026-05-26 |
| [089](089-browser-only-typescript-rewrite.md) | Browser-only TypeScript rewrite (v12) | Accepted | 2026-12-03 |
