# opencode-system-monitor

A Linux system monitor with per-CPU meters in the OpenCode and Kilo terminal sidebars.

```
System
CPU ▾ ▁▂▁▁▁▁▁▁▁▁   3%
 0 ░░░░░░░  1%  8 █░░░░░░  8%
 1 █░░░░░░ 11%  9 ░░░░░░░  2%
 2 ░░░░░░░  0% 10 ░░░░░░░  5%
 3 ░░░░░░░  1% 11 ░░░░░░░  4%
 4 ░░░░░░░  4% 12 ░░░░░░░  4%
 5 ░░░░░░░  0% 13 ░░░░░░░  1%
 6 ░░░░░░░  7% 14 ░░░░░░░  4%
 7 ░░░░░░░  2% 15 ░░░░░░░  0%
MEM ██░░░░░░░░  23% 3.6/15.3G
NET ↓85K/s ↑4.4K/s
```

Click **CPU** to hide or show the logical CPUs. Each meter refreshes once a second.
Green shows user time, the theme's error color shows kernel time (including interrupts),
blue shows nice time and the warning color shows stolen time. Shading indicates idle time
and I/O wait. Under WSL the numbers describe the Linux VM, not the Windows host.

## Install for Kilo

Clone the repository outside the plugin discovery directory:

```bash
git clone https://github.com/Sanket758/opencode-system-monitor.git ~/opencode-system-monitor
```

Add the absolute path to `kilo.tsx` to the `plugin` list in `~/.config/kilo/tui.json`.
Replace `/home/user` with your home directory and restart Kilo. Open a session with the sidebar visible.

```json
{ "plugin": ["file:///home/user/opencode-system-monitor/kilo.tsx"] }
```

## Install for OpenCode

```bash
git clone --depth 1 https://github.com/Sanket758/opencode-system-monitor.git ~/.config/opencode/plugins/system-monitor
```

That is the whole thing. OpenCode auto-discovers every directory under
`~/.config/opencode/plugins/`, loads `index.ts` and `tui.tsx` from it, and the panel appears in
the sidebar. No build step, no restart.

Update with `git -C ~/.config/opencode/plugins/system-monitor pull`.
Uninstall with `rm -rf ~/.config/opencode/plugins/system-monitor`.

### Why not `opencode plugin add`?

Installing it as a package (`opencode plugin add github:Sanket758/opencode-system-monitor`) does
not work on OpenCode 2.3.0. Package plugins are loaded from `node_modules`, and OpenCode only
rewrites *runtime* import specifiers there — not bare ones — so `@opentui/solid`, which exists only
inside the OpenCode binary, cannot be resolved:

```
Cannot find package '@opentui/solid' imported from
  .../node_modules/opencode-system-monitor/tui.tsx
```

A directory under `~/.config/opencode/plugins/` gets all specifiers rewritten, so that is the
supported install path for this build. If a later OpenCode release fixes package TUI plugins,
this repo can gain a `package.json` again without source changes.

## Requirements

- **Linux** — reads `/proc/stat`, `/proc/meminfo`, `/proc/net/dev`.
- **NVIDIA GPU (optional)** — `nvidia-smi` on `PATH`. The GPU row appears when present and
  quietly disappears when it is not; nothing else changes.
- **CPU temperature (optional)** — exposed via `coretemp`, `k10temp`, `zenpower` or
  `cpu_thermal` in `/sys/class/hwmon`.

## What it reads

| Row | Source | Notes |
| --- | --- | --- |
| CPU | `/proc/stat` | Delta of busy vs. total jiffies, 10-sample sparkline |
| MEM | `/proc/meminfo` | `used = MemTotal − MemAvailable`, i.e. the same figure `free -h` prints. Page cache counts as available, not used. |
| NET | `/proc/net/dev` | Bytes per second across all interfaces except `loopback` |
| GPU | `nvidia-smi` | Utilization and temperature, polled every third tick |

`MEM 55% 8.4/15.3G` is GiB, so a "16 GB" machine shows ~15.3G — firmware reserves the rest.
Percentage and absolute figure always share that denominator.

## Files

| File | Role |
| --- | --- |
| `index.ts` | Server entry — required by the plugin shape, does nothing |
| `monitor.ts` | Sampling and formatting, no UI code |
| `widget.tsx` | Shared sidebar display and CPU toggle |
| `tui.tsx`, `kilo.tsx` | OpenCode and Kilo slot registration, respectively |

`tui.tsx` carries a `/** @jsxImportSource @opentui/solid */` pragma. Without it the JSX compiles
against React, which OpenCode does not ship, and the plugin fails with
`Cannot find package 'react'`.

## License

MIT
