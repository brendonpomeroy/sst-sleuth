# SST Explorer

A desktop app for exploring and querying your [SST](https://sst.dev) local-dev function logs in real time.

When you run `sst dev`, the SST CLI exposes a local WebSocket that streams every Lambda invocation — its input, output, logs, errors, and execution report. SST Explorer connects to that socket and renders those invocations live, with rich filtering, custom labels, and configurable display, so you can watch and slice your functions' behavior while you develop.

## Features

- **Live invocation stream** — connects to the local `sst dev` WebSocket and accumulates invocations as they happen, upserting each one in place as it progresses (invoked → logs → success/error).
- **Per-function view** — invocations are grouped by function; browse everything together or focus on a single function via the sidebar.
- **Flexible filtering** — build `KEY <op> VALUE` rules over function, request ID, status, logs, input, output, error, or a custom dot-path expression. Combine multiple rules with AND/OR; operators include contains, equals, regex, and numeric comparisons.
- **Custom labels** — define reusable dot-path expressions to surface the fields you care about from each invocation's payload.
- **Configurable display** — toggle which fields show on each invocation row; preferences persist across sessions.
- **Connection resilience** — tries a list of socket URLs in round-robin order and auto-reconnects on drop.
- **Light/dark theme.**

## Tech stack

A **Tauri 2** desktop app: a **React 19 + TypeScript + Vite + Tailwind v4** frontend with a **Rust** backend, joined over Tauri's IPC bridge.

The frontend follows an MVVM + repository architecture (View → ViewModel → Repository → IPC). See [CLAUDE.md](CLAUDE.md) for the full architectural conventions.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) and npm
- The [Rust toolchain](https://www.rust-lang.org/tools/install) (for the Tauri backend)
- Tauri's [system prerequisites](https://tauri.app/start/prerequisites/) for your platform
- An SST v3 project running `sst dev` (the source of the log stream)

### Install

```bash
npm install
```

### Run

| Task                          | Command               |
|-------------------------------|-----------------------|
| Run app (dev, hot reload)     | `npm run tauri dev`   |
| Frontend only (Vite)          | `npm run dev`         |
| Build production bundle       | `npm run tauri build` |
| Type-check + build frontend   | `npm run build`       |

The dev server runs on `http://localhost:1420`. Use `npm run tauri dev` for normal work — it boots Vite and the Rust shell together.

Start `sst dev` in your SST project first; SST Explorer connects to its WebSocket automatically (default `ws://localhost:13557/socket`).

## Project layout

```
src/
  sst-dev-logs/      # the log-viewer feature: client, viewmodel, views, filters
    client.ts        # SstDevLogClient — WebSocket connection + invocation accumulation
    types.ts         # wire protocol + accumulated state types
    filters.ts       # pure filter model (rules, operators, matching)
    useLogViewerViewModel.ts  # presentation state + derived list
    LogViewer.tsx    # top-level view
    components/      # row, sidebar, toolbar, details, etc.
  components/        # shared UI primitives
  lib/               # cross-cutting helpers (theme, etc.)
src-tauri/           # Rust backend (Tauri shell)
```
