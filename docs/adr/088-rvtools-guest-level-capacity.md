# ADR-088: RVTools capacity computed from the guest-level view (FTT-free, mount-aware)

**Status:** Accepted — amended 2026-12-03 (v12.0.2, see Amendment)
**Date:** 2026-05-26
**Milestone:** main — vSAN sizing fidelity

## Context

StorePredict sizes PowerStore via `Required Capacity = Provisioned / DRR`, taking
`provisioned_mib` (and the displayed `in_use_mib`) directly from RVTools
`vInfo.Provisioned MiB` / `vInfo.In Use MiB`. Those are vCenter **datastore-level**
figures. On **vSAN** they are wrong in two opposite ways:

1. **FTT/mirror inflation.** vSAN reports provisioned/used including the resilience
   overhead (≈2× for FTT=1 RAID-1, 1.33× RAID-5, 1.5× RAID-6). PowerStore applies its
   own data protection, so carrying the source mirror into the target over-sizes it.
2. **Missing guest-mounted volumes.** Container/Kubernetes persistent volumes (vSAN
   CNS/FCD) and other in-guest mounts are not VMDKs, so they do not appear in the VM's
   `vInfo`/`vDisk` footprint — under-sizing those VMs.

Evidence from a real customer export (one vSAN cluster, 803 VMs, FTT=1; the source behind a
Dell Live Optics deck):

| Basis | Total | Note |
|---|---|---|
| `vInfo.Provisioned` (previous behaviour) | 950 TiB | FTT-inflated; per-VM wrong both ways |
| `Total disk capacity` (VMDK logical only) | 346 TiB | misses guest-mounted PVs |
| **`max(vPartition Capacity, VMDK logical)`** | **974 TiB** | FTT-free **and** mount-aware |
| `vPartition Consumed` (guest used) | 526 TiB | new `in_use` |
| Live Optics deck | 967 / 528 | — |

Per VM the previous basis was wrong in both directions and only *coincidentally* netted
out (one file server: 74.5 TiB vs. 28.7; one Kubernetes worker: 0.49 TiB vs. 38). RVTools exports
**no** FTT/storage-policy column in any version, so the inflation factor cannot be
derived — but the FTT-free guest figures are available directly. LiveOptics already
reports the guest-level (front-end) view, which is why it needed no correction.

## Decision

Recompute RVTools `provisioned_mib` / `in_use_mib` from the guest-level view, per VM, in
`_apply_guest_capacity_basis()` (in `parsers/rvtools.py`), mirroring the existing
LiveOptics multi-sheet pattern:

```
vmdk_logical = vInfo "Total disk capacity MiB"  (newer)  else  Σ vDisk "Capacity MiB"
provisioned_mib = max(Σ vPartition.Capacity, vmdk_logical)   # both FTT-free
in_use_mib      = Σ vPartition.Consumed  (when guest data exists, capped at provisioned)
```

`max(guest capacity, VMDK logical)` captures mounted PVs (guest view) while still covering
raw/unformatted disks the guest filesystem misses (VMDK logical). When a VM has neither
guest data nor disk capacity, it falls back to the raw `vInfo` value. Joins prefer
`VM UUID`, falling back to `VM` name. The recompute is uniform for all RVTools VMs (no vSAN
branching): it de-inflates vSAN VMs, captures container mounts, and leaves traditional /
non-vSAN VMs essentially unchanged (`samples/rvtools.xlsx`: 4.07 → 3.94 TiB).

This basis reproduces the Live Optics deck within **0.8%** (provisioned) and **0.3%**
(in_use) on that cluster, and is correct per-VM.

## Consequences

**Positive:**
- Defensible, per-VM-correct sizing on vSAN — no FTT over-sizing, no container under-sizing.
- Consistent with how LiveOptics (and the Dell Live Optics deck) report capacity.
- Deterministic; no guessed FTT divisor. Validated against a real customer deck.
- An upload-time `info` notification (i18n key `upload.vsan_capacity_basis`) surfaces the
  adjusted vs. raw totals, vSAN VM count, and fallback count; an INFO log records the same.

**Negative / caveats:**
- `vPartition` (guest filesystem) can include externally-mounted NFS/iSCSI volumes that may
  not migrate to PowerStore → slight over-count. This is the same front-end basis Live Optics
  uses, so it stays consistent with the deck and is acceptable for pre-sales.
- VMs without VMware Tools / guest data (≈2/803 here, 9/999 in a mixed export) fall back to
  the raw `vInfo` value, which on vSAN is still FTT-inflated — surfaced via the fallback count.

**Neutral / out of scope:**
- The customer-facing PDF/Excel report runs on the session-reconstructed DataFrame (where the
  `df.attrs` diagnostic is no longer present), so a data-driven report footnote is deferred to
  a follow-up that threads `RvtoolsCapacityInfo` through session state.
- No FTT/RAID divisor input or storage-policy parsing (not in the export; unnecessary here).
- No LiveOptics changes (already guest-level).

## Amendment (2026-12-03, v12.0.2): one row per filesystem

A newer export of the same cluster showed the guest sum was inflated, not mount-aware.
VMware Tools lists a filesystem once per mount point. On RHEL CoreOS / OpenShift and
Kubernetes nodes, `/`, `/sysroot`, `/etc`, `/var` and every container overlay or kubelet
volume mount report the same filesystem, so `Σ vPartition.Capacity` counted the OS disk
dozens of times per node:

| Basis (788 VMs) | Provisioned | In use |
|---|---|---|
| `Σ vPartition` as above | 1,144 TiB | 607 TiB |
| VMDK logical only | 385 TiB | — |
| `Σ vPartition`, one row per filesystem | 384 TiB | 194 TiB |

Every excess partition shared its `Disk Key`, capacity and consumed values with another
partition of the same VM. Partitions with no `Disk Key` (the only candidates for storage
outside the VMDKs) added 4.3 TiB once de-duplicated. The cluster's vSAN raw capacity
(about 1,956 TiB at FTT=1) cannot hold 1,144 TiB of logical data either. The earlier match
with the Live Optics deck is most likely because the deck summed the same guest mounts.

Decision: before summing, keep one vPartition row per VM and identical
(`Disk Key`, `Capacity MiB`, `Consumed MiB`); without a `Disk Key` column, per VM and
identical (capacity, consumed). Two volumes of the same size on different disks, or with
different consumed values, still both count. `provisioned = max(Σ guest, VMDK logical)`
is unchanged.

Consequence: sizing of container hosts drops sharply (on this cluster the Containers
category went from 739 to 16 TiB provisioned). Decks built with v11 or v12.0.0/12.0.1 on
such clusters over-sized them; re-run those analyses.

