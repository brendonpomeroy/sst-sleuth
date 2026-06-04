/**
 * Repository for exporting invocations to disk.
 *
 * The only place in this feature that talks to Tauri (the save dialog plugin
 * and the `write_text_file` command). ViewModels depend on the
 * `ExportRepository` abstraction so they stay free of IPC details and remain
 * testable with a fake.
 */

import { invoke } from "@tauri-apps/api/core";
import { save } from "@tauri-apps/plugin-dialog";
import type { DevInfo, Invocation } from "./types";

/** Outcome of an export attempt. */
export type ExportResult =
  | { kind: "saved"; path: string; count: number }
  | { kind: "cancelled" };

export interface ExportRepository {
  /**
   * Prompt for a destination and write the invocations as raw JSON. Resolves to
   * `cancelled` if the user dismisses the save dialog. Rejects on write failure.
   */
  exportInvocations(invocations: Invocation[], info: DevInfo): Promise<ExportResult>;
}

/** Build the JSON document written to disk — metadata plus the raw invocations. */
function buildDocument(invocations: Invocation[], info: DevInfo) {
  return {
    exportedAt: new Date().toISOString(),
    app: info.app ?? null,
    stage: info.stage ?? null,
    region: info.region ?? null,
    count: invocations.length,
    invocations, // raw invocation objects, exactly as captured
  };
}

/** Suggested filename, e.g. `sst-invocations-my-app-dev-2026-06-04.json`. */
function defaultFileName(info: DevInfo): string {
  const parts = ["sst-invocations", info.app, info.stage]
    .filter(Boolean)
    .map((p) => String(p).replace(/[^a-z0-9-_]+/gi, "-"));
  const date = new Date().toISOString().slice(0, 10);
  return `${parts.join("-")}-${date}.json`;
}

export const tauriExportRepository: ExportRepository = {
  async exportInvocations(invocations, info) {
    const path = await save({
      defaultPath: defaultFileName(info),
      filters: [{ name: "JSON", extensions: ["json"] }],
    });
    if (!path) return { kind: "cancelled" };

    const contents = JSON.stringify(buildDocument(invocations, info), null, 2);
    await invoke("write_text_file", { path, contents });
    return { kind: "saved", path, count: invocations.length };
  },
};
