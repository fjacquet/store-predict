# Getting Started

## Use the app

Open <https://fjacquet.github.io/store-predict/>. There is nothing to install: your files are processed in the browser and never leave it.

## Supported file formats

| Format | Extension | Source |
|--------|-----------|--------|
| RVTools | `.xlsx` | vInfo (plus vPartition / vDisk when present) |
| LiveOptics | `.xlsx`, `.csv`, `.zip` bundle | VMs, VM disks, VM performance |
| Session file | `.json` | Saved from a previous StorePredict v12 session |

You can load one RVTools and one LiveOptics file together; they are merged. Python session archives from v11 cannot be restored.

## Workflow

1. **Upload**: drop one or two exports, or a session file.
2. **Review**: check each VM's workload and DRR, largest capacity first.
3. **Scope**: limit the sizing to selected datacenters and clusters.
4. **Concerns** and **Layout**: read the health findings and compare datastore strategies.
5. **Export**: download the PPTX deck and XLSX workbook.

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
