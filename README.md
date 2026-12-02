# StorePredict

[![CI](https://github.com/fjacquet/store-predict/actions/workflows/ci.yml/badge.svg)](https://github.com/fjacquet/store-predict/actions/workflows/ci.yml)
![Version](https://img.shields.io/badge/version-12.0.0-green)

Pre-sales sizing tool that analyzes VMware workload exports (RVTools, LiveOptics) to predict Data Reduction Ratios (DRR) on Dell PowerStore arrays.

**Live app: <https://fjacquet.github.io/store-predict/>**

## Privacy

StorePredict runs entirely in your browser. Your exports are parsed locally, never uploaded, and never written to browser storage: refresh the page and the data is gone. The only things stored are your theme and language preferences. A session can be saved to a file you keep.

## Features

- **Upload**: RVTools `.xlsx`, LiveOptics `.xlsx`/`.csv`/`.zip`, or both merged.
- **Review**: VM by VM, sorted by capacity, with rule provenance, per-VM workload and DRR overrides, a datacenter/cluster scope filter, and a "% reviewed" progress bar.
- **Concerns**: health checks with remediation hints and CSV export.
- **Layout**: three datastore strategies with a recommendation.
- **Compute**: link to PreSizion for compute sizing.
- **Export**: PowerPoint deck and Excel workbook, with an optional customer logo and a deck language.
- **Session file**: save and restore your work as JSON.
- **Languages**: French (primary), English, German, Italian.

## Local development

```bash
npm ci
npm run dev
```

Full gate:

```bash
npm run typecheck && npx @biomejs/biome check . && npm run test:coverage && npm run build && npm run check:bundle-size && npm run check:supply-chain
```

## Documentation

<https://fjacquet.github.io/store-predict/docs/>

## License

See [LICENSE](LICENSE) for details.
