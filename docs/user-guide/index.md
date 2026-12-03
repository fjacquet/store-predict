# User Guide

## Overview

StorePredict helps pre-sales engineers size PowerStore arrays by analyzing VMware workload exports and predicting Data Reduction Ratios (DRR). It runs entirely in your browser: no file is uploaded anywhere.

## Workflow

```mermaid
graph LR
    A[Upload] --> B[Review]
    B --> D[Concerns]
    D --> E[Layout]
    E --> F[Export]
```

### 1. Upload

Drop up to four RVTools (`.xlsx`) exports plus one LiveOptics (`.xlsx`, `.csv`, `.zip`) export, and they are merged. A VM found in several RVTools files (same VM UUID) is counted once, keeping the row from the first file; the Review screen says how many were merged. You can also restore a session file here. Format detection is by content, not extension.

### 2. Review

VMs are listed one by one, sorted by capacity, each row shaded as a bar proportional to its size. For every VM you can:

- see the rule that classified it (or Unclassified, shown in gold);
- change its workload, or assign several (the lowest, most conservative DRR applies);
- type a manual DRR, which wins over the workload DRR;
- ignore it, or confirm it.

Use the datacenter and cluster filters in the settings bar to limit the sizing to a scope.

The KPI strip shows provisioned and required capacity, Unclassified capacity at the agreed DRR, and the share of capacity reviewed. Confirming or editing a VM counts as reviewed.

### 3. Concerns

Health checks (missing data, powered-off ratio, unknown ratio, IOPS budget, HA, hardware versions and more) with severity and remediation hints. Export them as CSV.

### 4. Layout

Compares three datastore strategies (consolidation, performance, uniform) and recommends one. When the export has no performance data, IOPS are estimated per workload from defaults, so the performance figures are indicative only.

### 5. Export

- **PPTX deck**: executive summary, DRR story, workload mix, recommendation, breakdown, layout and findings. Choose the deck language; add an optional customer logo (not saved in the session file).
- **XLSX workbook**: summary, VM detail, layout and findings sheets.

### Compute

The Compute tab links to PreSizion for compute sizing.

## Session save and restore

Use the session buttons to download your work as a JSON file and restore it later, for example between customer meetings. The file contains customer data and lives only where you save it. Nothing is stored in the browser.

## DRR categories

The DRR depends on the workload type. Examples:

| Workload | DRR | Effect |
|----------|-----|--------|
| Database (SQL, Oracle) | 5:1 | High compression |
| VDI Full Clone | 8:1 | Very high dedup |
| VDI Linked Clone / PVS | 2:1 | Mostly deduped already |
| VDI Instant Clone | 1:1 | Already deduped |
| Virtual Machines (general) | 5:1 | Standard |
| Unknown (Reducible) | 5:1 | Default for Unclassified, adjustable |

The complete reference table is `src/data/DRR.csv`. Other storage models use a flat DRR: PowerFlex 2.0, PowerVault 1.0.

## Privacy

Parsing and export run in Web Workers. The page's Content Security Policy only allows connections to its own origin and network calls are blocked in code. Only the `storepredict-theme` and `storepredict-lang` preferences are kept in the browser.
