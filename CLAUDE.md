# CLAUDE.md

Guidance for working in this repo. This is a **Tauri 2** desktop app: a **React 19 + TypeScript + Vite + Tailwind v4** frontend talking to a **Rust** backend over Tauri's IPC bridge.

The owner builds Flutter apps with **MVVM + repository pattern** and expects the same logic scoping and decoupling here. This document defines how those patterns translate to a Tauri stack. Follow it. When a change would violate a rule here, stop and flag it rather than quietly breaking the layering.

---

## Mental model: a Tauri app is two layered apps joined at an IPC seam

```
┌─────────────────────── Frontend (React/TS) ───────────────────────┐
│  View (components)  →  ViewModel (hooks)  →  Repository (TS)        │
│        UI only         presentation logic     data access / IPC     │
└────────────────────────────────┬───────────────────────────────────┘
                                  │  invoke() / events   ← the seam →
┌────────────────────────────────┴───────────────────────────────────┐
│  Command (thin)  →  Service (use case)  →  Repository (Rust)         │
│   IPC adapter        business logic         persistence / external   │
└─────────────────────── Backend (Rust) ─────────────────────────────┘
```

Treat the IPC boundary like a network boundary. Neither side leaks its internals across it. The frontend never assumes how Rust stored something; Rust never assumes how the UI renders it. The contract is the set of `#[tauri::command]` signatures and the serde DTOs they exchange.

### Flutter → Tauri concept map

| Flutter (your world)        | Frontend equivalent            | Backend equivalent              |
|-----------------------------|--------------------------------|----------------------------------|
| Widget / `build()`          | React component (View)         | —                                |
| ViewModel (`ChangeNotifier`)| Custom hook `useXViewModel`    | —                                |
| `Provider` / Riverpod       | Hook + (TanStack Query/Zustand)| —                                |
| Repository (abstract)       | TS repository interface        | Rust repository trait            |
| Data source (Dio/sqflite)   | `invoke()` wrapper             | sqlx / reqwest / fs              |
| Model / entity / DTO        | TS type + Zod schema           | serde struct / domain struct     |
| `Either`/`Result` error     | discriminated union result     | `Result<T, AppError>`            |
| DI container (`get_it`)      | hook composition / context     | Tauri managed state (`.manage`)  |

---

## Frontend architecture (React = the View + ViewModel + Repository layers)

Four layers, strictly one-directional dependencies: **View → ViewModel → Repository → IPC**. A layer may only import the layer directly below it.

### 1. Models (`src/models/`)
Plain TypeScript types describing domain entities and the DTOs crossing the IPC seam. Define a **Zod schema** for anything coming back from Rust and parse at the repository edge — the IPC boundary is untrusted input the same way an HTTP response is.

```ts
// src/models/stack.ts
import { z } from "zod";

export const StackSchema = z.object({
  name: z.string(),
  stage: z.string(),
  updatedAt: z.coerce.date(),
});
export type Stack = z.infer<typeof StackSchema>;
```

Models contain **no** React, no `invoke`, no side effects. Field names match the serde JSON the backend emits (configure serde with `#[serde(rename_all = "camelCase")]` so both sides speak camelCase — see backend section).

### 2. Repositories (`src/repositories/`)
The **only** place in the frontend that calls `invoke` or subscribes to Tauri events. A repository exposes domain methods, returns domain models (parsed), and hides every Tauri detail. Define an interface so ViewModels depend on an abstraction (and tests can supply a fake), exactly like an abstract `Repository` in Flutter.

```ts
// src/repositories/stack_repository.ts
import { invoke } from "@tauri-apps/api/core";
import { StackSchema, type Stack } from "../models/stack";

export interface StackRepository {
  list(): Promise<Stack[]>;
  refresh(name: string): Promise<Stack>;
}

export const tauriStackRepository: StackRepository = {
  async list() {
    const raw = await invoke("list_stacks");          // command name = contract
    return StackSchema.array().parse(raw);
  },
  async refresh(name) {
    return StackSchema.parse(await invoke("refresh_stack", { name }));
  },
};
```

Rules:
- `invoke` command names and arg shapes live here and **nowhere else**. Searching the codebase for a command name should hit exactly one file.
- Parse/validate responses here. Map raw IPC errors into typed domain errors here (see Error handling).
- No React imports. A repository is callable from a plain test.

### 3. ViewModels (`src/viewmodels/`) — presentation logic as hooks
A custom hook is the React equivalent of a Flutter `ChangeNotifier` ViewModel: it owns view state, exposes commands, and contains the presentation logic. **Components hold no business logic; ViewModels hold no JSX.**

```ts
// src/viewmodels/use_stacks_viewmodel.ts
import { useCallback, useState } from "react";
import type { StackRepository } from "../repositories/stack_repository";
import type { Stack } from "../models/stack";

export function useStacksViewModel(repo: StackRepository) {
  const [stacks, setStacks] = useState<Stack[]>([]);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      setStacks(await repo.list());
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }, [repo]);

  return { stacks, status, load };
}
```

- The repository is **injected** (passed in), not imported-and-called inline — this keeps the ViewModel testable and the dependency explicit, mirroring constructor injection in Flutter. Wire the concrete repo at the composition root (see DI below).
- ViewModels expose intention-revealing commands (`load`, `refresh`, `select`), not raw setters.
- For server/IPC-state caching, retries, and dedup, prefer **TanStack Query** *inside* the ViewModel hook rather than hand-rolling loading flags. The component still only sees the ViewModel's surface.

### 4. Views (`src/views/` or `src/components/`)
Dumb, declarative components. They call a ViewModel and render its state. No `invoke`, no `fetch`, no business rules, no data massaging beyond trivial formatting.

```tsx
// src/views/StacksView.tsx
import { useEffect } from "react";
import { useStacksViewModel } from "../viewmodels/use_stacks_viewmodel";
import { tauriStackRepository } from "../repositories/stack_repository";

export function StacksView() {
  const vm = useStacksViewModel(tauriStackRepository); // composition root for this screen
  useEffect(() => { vm.load(); }, [vm.load]);

  if (vm.status === "loading") return <Spinner />;
  if (vm.status === "error") return <ErrorState onRetry={vm.load} />;
  return <ul>{vm.stacks.map((s) => <li key={s.name}>{s.name}</li>)}</ul>;
}
```

### Dependency injection
Keep it boring. The default composition root is the screen-level View passing the concrete repository into the ViewModel (shown above). For app-wide singletons (a configured client, a shared cache), use a small React Context that provides repository instances; ViewModels read repos from context. Avoid a global service-locator grab-bag.

### State management guidance
- **IPC / async data** → TanStack Query, owned by ViewModels. It is your `FutureProvider`/`AsyncNotifier` analog.
- **Cross-view client/UI state** (selection, filters, theme) → a small **Zustand** store, treated as a ViewModel for shared state. One store per concern, not one mega-store.
- **Local view state** → `useState`/`useReducer` inside the ViewModel hook.
- Do **not** reach for Redux/heavy boilerplate. Do not put server data in Zustand and re-implement caching.
- None of these libraries are installed yet — add them deliberately when a screen needs them, and keep them behind the ViewModel layer so swapping is cheap.

---

## Backend architecture (Rust = thin command shell over real layers)

The biggest Tauri anti-pattern is fat `#[tauri::command]` functions that do business logic, DB access, and HTTP all inline. Don't. Commands are **adapters**, the same way a Flutter widget shouldn't contain repository code.

```
command (IPC adapter)  →  service (use case / business logic)  →  repository (data) → domain
```

### Layout (`src-tauri/src/`)
```
src-tauri/src/
  lib.rs              # builder, plugins, .manage(state), generate_handler!
  main.rs             # entrypoint only (leave as-is)
  commands/           # thin #[tauri::command] fns, grouped by feature
  services/           # business logic / use cases — no tauri imports
  repositories/       # data access traits + impls (sqlx, reqwest, fs)
  domain/             # entities + AppError
  state.rs            # AppState held via Tauri managed state
```

### Commands are thin
A command deserializes args, pulls dependencies from managed state, calls one service method, and maps the result to a DTO. No business logic.

```rust
// commands/stack.rs
#[tauri::command]
pub async fn list_stacks(state: tauri::State<'_, AppState>) -> Result<Vec<StackDto>, AppError> {
    let stacks = state.stack_service.list().await?;   // delegate
    Ok(stacks.into_iter().map(StackDto::from).collect())
}
```

- Keep `lib.rs` as the composition root: build dependencies, `.manage(AppState { .. })`, register every command in `generate_handler!`.
- Commands return `Result<T, AppError>`; never `unwrap()`/`expect()`/`panic!` in a command path — a panic crashes the IPC call opaquely.

### Services hold business logic
Pure-ish Rust, no `tauri::` imports. Depend on repository **traits**, not concrete types, so logic is unit-testable without a window or a real DB.

```rust
// services/stack_service.rs
pub struct StackService<R: StackRepo> { repo: R }
impl<R: StackRepo> StackService<R> {
    pub async fn list(&self) -> Result<Vec<Stack>, AppError> { self.repo.all().await }
}
```

### Repositories own persistence/external I/O
A trait plus an implementation (sqlx, reqwest, filesystem, a CLI shell-out). Swapping a fake for tests = implementing the trait.

### Domain & errors
Define one `AppError` enum, derive `serde::Serialize` and `thiserror::Error`, and return it from commands so the frontend receives a structured, typed error rather than a stringified panic.

```rust
#[derive(Debug, thiserror::Error, serde::Serialize)]
#[serde(tag = "kind", content = "message")]
pub enum AppError {
    #[error("not found: {0}")] NotFound(String),
    #[error("io: {0}")]        Io(String),
}
```

The frontend repository maps this shape into a TS discriminated union — keeping error handling symmetric across the seam.

---

## The IPC contract (the seam)

This is the single most important interface in the app. Guard it.

- **DTOs, not domain objects, cross the seam.** Define explicit serde structs for IPC payloads; don't serialize internal domain entities directly. The TS `models/` mirror these.
- **camelCase everywhere.** Annotate IPC structs with `#[serde(rename_all = "camelCase")]` so TS doesn't deal with `snake_case`.
- **One source of truth for command names.** A command string appears in exactly one Rust `generate_handler!` entry and one TS repository method. If you add a command, you touch both sides in the same change.
- **Typed results both ways.** `Result<T, AppError>` in Rust → `try/catch` with typed mapping in the TS repository. The frontend never sees a raw Rust error string in a component.
- **Events for push, commands for pull.** Use `app.emit`/`listen` for backend-initiated updates (progress, file changes); subscribe only inside repositories and surface them through the ViewModel.
- Consider generating TS types from Rust (e.g. `ts-rs`/`tauri-specta`) to keep models in sync — adopt it once the contract grows beyond a handful of commands.

---

## Security & capabilities

- Permissions are **deny-by-default**. Grant the minimum in `src-tauri/capabilities/*.json`; never widen scope "to make it work" without justifying it.
- Keep secrets, tokens, and privileged operations in **Rust**, exposed through narrow commands — not in the frontend bundle.
- Set a real CSP in `tauri.conf.json` before shipping (currently `"csp": null` — fine for scaffolding, not for release).
- Validate command arguments in Rust; treat everything from the webview as untrusted.

---

## Folder structure (target)

```
src/
  models/         # TS types + Zod schemas (domain & DTOs)
  repositories/   # invoke/event wrappers — ONLY place that imports @tauri-apps
  viewmodels/     # custom hooks: presentation logic & state
  views/          # dumb React components
  lib/            # cross-cutting helpers (formatting, etc.)
src-tauri/src/
  commands/ services/ repositories/ domain/ state.rs lib.rs main.rs
```

The current scaffold (`App.tsx` with inline content, the demo `greet` command) is starter code — refactor toward this structure as real features land. The `greet` command is a fine reference for the IPC mechanic but should be deleted once a real command exists.

---

## Conventions & rules

**Do**
- Keep one-directional dependencies: View → ViewModel → Repository → IPC; Command → Service → Repository → Domain.
- Inject dependencies (repos into ViewModels, repo traits into services) so every layer is testable in isolation.
- Parse/validate at boundaries (Zod on the way in from IPC, serde + arg checks on the way into Rust).
- Co-locate by feature when a feature grows (e.g. `models/stack.ts`, `viewmodels/use_stacks_viewmodel.ts`, `commands/stack.rs`).
- Return typed results across the seam; map errors at the repository edge.

**Don't**
- Call `invoke`, `listen`, or `fetch` from a component or ViewModel — repositories only.
- Put business logic in a component or in a `#[tauri::command]`.
- Put JSX in a ViewModel, or React imports in a model/repository.
- `unwrap`/`expect`/`panic!` on a command path.
- Serialize internal domain structs directly across IPC, or leak `snake_case` to TS.
- Widen capability permissions without a stated reason.

---

## Commands

| Task                        | Command                |
|-----------------------------|------------------------|
| Run app (dev, hot reload)   | `npm run tauri dev`    |
| Frontend only (Vite)        | `npm run dev`          |
| Build production bundle      | `npm run tauri build`  |
| Type-check + build frontend | `npm run build`        |
| Rust check                  | `cargo check` (in `src-tauri/`) |
| Rust tests                  | `cargo test` (in `src-tauri/`)  |

Dev server runs on `http://localhost:1420` (see `tauri.conf.json`). Use `npm run tauri dev` for normal work — it boots Vite and the Rust shell together.
