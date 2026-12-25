//! Transport for the `sst dev` `/stream` NDJSON feed.
//!
//! The SST CLI serves two local endpoints: a `/socket` WebSocket (which the
//! frontend already consumes directly for `invocation` events) and a `/stream`
//! HTTP feed carrying the *entire* internal event bus — function errors, build
//! failures, per-line logs, deploy status. The `/stream` endpoint sends no CORS
//! headers, so the webview can't `fetch` it; we proxy it from Rust instead.
//!
//! This module is deliberately dumb: it connects, splits the chunked body on
//! newlines, and forwards each raw JSON line to the frontend as a Tauri event.
//! All SST-protocol knowledge (event types, field shapes) lives in one place on
//! the frontend — the stream repository — exactly like the WebSocket client.
//!
//! Lifecycle mirrors the frontend WS client: `start_sst_stream` is idempotent
//! (a new start cancels any prior connection), reconnects every 3s on drop, and
//! `stop_sst_stream` tears it down.

use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::time::Duration;

use futures_util::StreamExt;
use tauri::{AppHandle, Emitter, State};

/// Event name carrying one raw NDJSON line (`{"type":..,"event":..}` as a string).
const EVENT_LINE: &str = "sst-stream-line";
/// Event name carrying connection-lifecycle transitions (`connecting`/`open`/`closed`).
const EVENT_STATUS: &str = "sst-stream-status";

const RECONNECT: Duration = Duration::from_secs(3);

/// Managed state: the cancellation flag for the live stream task, if any.
#[derive(Default)]
pub struct StreamState {
    cancel: Mutex<Option<Arc<AtomicBool>>>,
}

/// Begin streaming `/stream` into frontend events. Idempotent: a second call
/// cancels the previous connection and starts fresh (e.g. after a URL change).
#[tauri::command]
pub fn start_sst_stream(app: AppHandle, state: State<'_, StreamState>, url: String) {
    let flag = Arc::new(AtomicBool::new(false));
    {
        let mut guard = state.cancel.lock().expect("stream cancel mutex poisoned");
        if let Some(prev) = guard.replace(flag.clone()) {
            prev.store(true, Ordering::SeqCst); // signal the old task to exit
        }
    }
    tauri::async_runtime::spawn(run_stream(app, url, flag));
}

/// Stop the live stream (if any) and stop reconnecting.
#[tauri::command]
pub fn stop_sst_stream(app: AppHandle, state: State<'_, StreamState>) {
    if let Some(flag) = state.cancel.lock().expect("stream cancel mutex poisoned").take() {
        flag.store(true, Ordering::SeqCst);
    }
    let _ = app.emit(EVENT_STATUS, "closed");
}

/// Connect/read/reconnect loop. Runs until `cancel` is set.
async fn run_stream(app: AppHandle, url: String, cancel: Arc<AtomicBool>) {
    let client = match reqwest::Client::builder().build() {
        Ok(c) => c,
        Err(_) => return,
    };

    while !cancel.load(Ordering::SeqCst) {
        let _ = app.emit(EVENT_STATUS, "connecting");

        match client.get(&url).send().await {
            Ok(resp) if resp.status().is_success() => {
                let _ = app.emit(EVENT_STATUS, "open");
                read_objects(&app, resp, &cancel).await;
            }
            // Unreachable URL or non-2xx: fall through to reconnect.
            _ => {}
        }

        let _ = app.emit(EVENT_STATUS, "closed");
        if cancel.load(Ordering::SeqCst) {
            break;
        }
        sleep_cancellable(RECONNECT, &cancel).await;
    }
}

/// Guard against a malformed/never-closing object growing the buffer unbounded.
const MAX_OBJECT_BYTES: usize = 32 * 1024 * 1024;

/// Drain the chunked response body, emitting one event per top-level JSON object.
///
/// `/stream` concatenates JSON objects with no delimiter (`}{`), not newlines —
/// so we scan brace depth (string- and escape-aware) and emit each complete
/// top-level object. Whitespace/newlines between objects, if any ever appear,
/// are skipped, so this also handles a newline-delimited variant transparently.
async fn read_objects(app: &AppHandle, resp: reqwest::Response, cancel: &Arc<AtomicBool>) {
    let mut stream = resp.bytes_stream();
    let mut buf: Vec<u8> = Vec::new();
    let mut depth: i32 = 0;
    let mut in_string = false;
    let mut escaped = false;
    let mut started = false; // currently inside a top-level object

    while let Some(chunk) = stream.next().await {
        if cancel.load(Ordering::SeqCst) {
            return;
        }
        let bytes = match chunk {
            Ok(b) => b,
            Err(_) => return, // connection dropped — caller reconnects
        };

        for &b in bytes.iter() {
            if !started {
                // Between objects: skip anything until the next opening brace.
                if b == b'{' {
                    started = true;
                    depth = 0;
                    in_string = false;
                    escaped = false;
                    buf.clear();
                } else {
                    continue;
                }
            }

            buf.push(b);

            if in_string {
                if escaped {
                    escaped = false;
                } else if b == b'\\' {
                    escaped = true;
                } else if b == b'"' {
                    in_string = false;
                }
            } else {
                match b {
                    b'"' => in_string = true,
                    b'{' => depth += 1,
                    b'}' => {
                        depth -= 1;
                        if depth == 0 {
                            // Lossy is fine: the frontend re-parses the JSON.
                            let _ = app.emit(EVENT_LINE, String::from_utf8_lossy(&buf).to_string());
                            buf.clear();
                            started = false;
                        }
                    }
                    _ => {}
                }
            }

            if buf.len() > MAX_OBJECT_BYTES {
                // Corrupt/never-closing object — drop and resync on the next '{'.
                buf.clear();
                started = false;
            }
        }
    }
}

/// Sleep, but wake early (and return) if cancellation is requested.
async fn sleep_cancellable(dur: Duration, cancel: &Arc<AtomicBool>) {
    let step = Duration::from_millis(100);
    let mut waited = Duration::ZERO;
    while waited < dur {
        if cancel.load(Ordering::SeqCst) {
            return;
        }
        tokio::time::sleep(step).await;
        waited += step;
    }
}
