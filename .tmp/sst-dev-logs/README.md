# sst-dev-logs

A drop-in **React + TypeScript** module that views live logs from the SST app you're
currently running with `sst dev`. It connects directly to the local WebSocket the
SST CLI exposes — no cloud Console, no auth, no Replicache.

Reconstructed from the SST Console SPA bundle. The "env you're working with" is, by
definition, whatever `sst dev` is currently running: the CLI only serves that one
local session on the socket below.

## How it works

When `sst dev` is running, the CLI listens on a local WebSocket:

```
ws://localhost:13557/socket      (primary)
wss://localhost:13557/socket     (fallback)
wss://localhost:14557/socket     (fallback)
```

Every message is JSON `{ type, properties }`. The events that matter for logs:

| `type`             | `properties`                                          |
| ------------------ | ----------------------------------------------------- |
| `function.invoked` | `{ functionID, requestID, event }`                    |
| `worker.stdout`    | `{ functionID, message }`                             |
| `function.success` | `{ functionID, requestID, body }`                     |
| `function.error`   | `{ functionID, requestID, errorType, errorMessage, trace }` |
| `log.cleared`      | `{ source }`                                          |

The client reduces these into per-invocation state (`Invocation` in `types.ts`):
each `function.invoked` opens an invocation keyed by `requestID`, `worker.stdout`
appends log lines, and `function.success` / `function.error` close it out.

## Files

| File               | Purpose                                                            |
| ------------------ | ------------------------------------------------------------------ |
| `types.ts`         | Wire-event and `Invocation` types.                                 |
| `client.ts`        | `SstDevLogClient` — framework-agnostic WS client + reducer.        |
| `useSstDevLogs.ts` | React hook wrapping the client (`useSyncExternalStore`).           |
| `LogViewer.tsx`    | Minimal, dependency-free viewer component. Restyle freely.         |

## Use it

```tsx
import { LogViewer } from "./sst-dev-logs/LogViewer";

export default function App() {
  return <LogViewer />;
}
```

Or drive the client yourself:

```ts
import { useSstDevLogs } from "./sst-dev-logs/useSstDevLogs";

function Logs() {
  const { status, all, byFunction, clearAll } = useSstDevLogs({
    // urls: ["ws://localhost:13557/socket"], // override the port if needed
    // maxPerFunction: 1000,
  });
  // ...render
}
```

Without React:

```ts
import { SstDevLogClient } from "./sst-dev-logs/client";

const client = new SstDevLogClient({ onLog: console.log });
const off = client.subscribe((snap) => console.log(snap.status, snap.all.length));
client.start();
// later: off(); client.stop();
```

## Tauri setup notes

This module runs the WebSocket **in the webview** (the React side), which is the
simplest path. Two things to check in your Tauri project:

1. **Content Security Policy.** If you set a CSP in `tauri.conf.json`, allow the dev
   socket under `connect-src`:

   ```json
   {
     "app": {
       "security": {
         "csp": "default-src 'self'; connect-src 'self' ws://localhost:13557 ws://localhost:14557 wss://localhost:13557 wss://localhost:14557"
       }
     }
   }
   ```

   If `csp` is `null` (the default), no change is needed.

2. **Mixed content.** Connecting to `ws://localhost` from the webview is allowed
   because localhost is treated as a secure context. The `wss://` fallbacks target
   the SST CLI's self-signed cert and may fail TLS verification in the webview — the
   plain `ws://localhost:13557` primary is the reliable one for local dev.

### Optional: connect from Rust instead

If you'd rather not open the socket from the webview (e.g. to avoid CSP entirely or
to keep the connection alive across window reloads), move the connection into the
Rust side with [`tokio-tungstenite`](https://crates.io/crates/tokio-tungstenite),
forward each parsed message to the frontend via `app.emit("sst-dev-event", payload)`,
and replace the `WebSocket` plumbing in `client.ts` with a `@tauri-apps/api/event`
`listen("sst-dev-event", …)`. The reducer logic in `client.ts` stays identical.

## Notes / limitations

- `cold` is always `false` here — the bundle doesn't derive cold starts from this
  stream. Wire it up later if you need it.
- Event/property shapes are reconstructed from a Console snapshot and target SST v3
  (`sst dev`). If your CLI version differs, log a raw message (`onLog`) and adjust
  `types.ts`.
- For **deployed** (non-dev) stages the Console reads CloudWatch, not this socket —
  out of scope here since you only need your dev env.
