# Getting Started

## Use the app

Open <https://fjacquet.github.io/store-predict/>. There is nothing to install: your files are processed in the browser and never leave it.

## Supported file formats

| Format | Extension | Source |
|--------|-----------|--------|
| RVTools | `.xlsx` | vInfo (plus vPartition / vDisk when present) |
| LiveOptics | `.xlsx`, `.csv`, `.zip` bundle | VMs, VM disks, VM performance |
| Session file | `.json` | Saved from a previous StorePredict v12 session |

You can load up to four RVTools exports plus one LiveOptics file together; they are merged. A VM found in several RVTools files (same VM UUID) is counted once, keeping the row from the first file; the Review screen says how many were merged. Python session archives from v11 cannot be restored.

## Workflow

1. **Upload**: drop up to five exports (up to four RVTools and one LiveOptics), or a session file.
2. **Review**: check each VM's workload and DRR, largest capacity first. Filter by datacenter and cluster here.
3. **Concerns** and **Layout**: read the health findings and compare datastore strategies.
4. **Export**: download the PPTX deck and XLSX workbook.

See the [User Guide](user-guide/index.md) for each screen.

## Run locally

Requires Node 24 or later.

```bash
npm ci
npm run dev
```

## Quality gate

```bash
npm run typecheck
npx @biomejs/biome check .
npm run test:coverage
npm run build
npm run check:bundle-size
npm run check:supply-chain
```
