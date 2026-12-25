/**
 * Shared, ref-counted owner of the single backend `/stream` task.
 *
 * The Rust transport runs one global stream and emits `sst-stream-line` /
 * `sst-stream-status` events. Multiple frontend consumers (the problems banner,
 * the activity firehose) must share it: if each called `start_sst_stream` /
 * `stop_sst_stream` independently they'd cancel each other. This module is the
 * one place that invokes those commands and listens to those events — it starts
 * the backend on the first subscriber and stops it when the last leaves.
 */

import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type { ConnectionStatus } from "./types";

/** Default `/stream` URL — same host/port as the `/socket` feed. */
export const DEFAULT_STREAM_URL = "http://localhost:13557/stream";

export interface StreamSubscription {
  /** One raw NDJSON line (`{ type, event }` as a string). */
  onLine?: (line: string) => void;
  onStatus?: (status: ConnectionStatus) => void;
}

/** True when running inside the Tauri webview (vs. a plain `vite` browser tab). */
function inTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function mapStatus(raw: string): ConnectionStatus {
  return raw === "open" || raw === "closed" ? raw : "connecting";
}

class StreamSource {
  private readonly subs = new Set<StreamSubscription>();
  private unlistenLine: UnlistenFn | null = null;
  private unlistenStatus: UnlistenFn | null = null;
  private starting = false;
  private status: ConnectionStatus = "connecting";

  /** Attach a consumer; starts the backend stream if it's the first. */
  subscribe(sub: StreamSubscription): () => void {
    this.subs.add(sub);
    sub.onStatus?.(this.status);
    void this.ensureStarted();
    return () => {
      this.subs.delete(sub);
      if (this.subs.size === 0) void this.stop();
    };
  }

  private async ensureStarted(): Promise<void> {
    if (!inTauri()) {
      this.setStatus("closed"); // /stream needs the Rust proxy; absent in browser-only dev
      return;
    }
    if (this.unlistenLine || this.starting) return;
    this.starting = true;
    try {
      this.unlistenLine = await listen<string>("sst-stream-line", (e) => {
        for (const s of this.subs) s.onLine?.(e.payload);
      });
      this.unlistenStatus = await listen<string>("sst-stream-status", (e) => {
        this.setStatus(mapStatus(e.payload));
      });
      await invoke("start_sst_stream", { url: DEFAULT_STREAM_URL });
    } catch {
      this.setStatus("closed");
    } finally {
      this.starting = false;
      if (this.subs.size === 0) void this.stop(); // everyone left mid-start
    }
  }

  private async stop(): Promise<void> {
    this.unlistenLine?.();
    this.unlistenLine = null;
    this.unlistenStatus?.();
    this.unlistenStatus = null;
    if (inTauri()) {
      try {
        await invoke("stop_sst_stream");
      } catch {
        // best-effort teardown
      }
    }
  }

  private setStatus(status: ConnectionStatus): void {
    this.status = status;
    for (const sub of this.subs) sub.onStatus?.(status);
  }
}

/** Process-wide singleton. */
export const streamSource = new StreamSource();
