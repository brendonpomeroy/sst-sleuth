/**
 * Repository for `/stream` *problems* (errors + build failures).
 *
 * Consumes the shared `streamSource` (which owns the single backend stream) and
 * maps each raw line into a `StreamProblem`, dropping everything else. The
 * activity firehose consumes the same source for the unfiltered view.
 */

import { streamSource } from "./streamSource";
import { parseStreamLine, type StreamProblem } from "./streamEvents";
import type { ConnectionStatus } from "./types";

export interface StreamHandlers {
  onProblem: (problem: StreamProblem) => void;
  onStatus: (status: ConnectionStatus) => void;
}

export interface StreamRepository {
  /** Subscribe to problems. Resolves to an unsubscribe function. */
  connect(handlers: StreamHandlers): Promise<() => void>;
}

export const tauriStreamRepository: StreamRepository = {
  async connect({ onProblem, onStatus }) {
    return streamSource.subscribe({
      onLine: (line) => {
        const problem = parseStreamLine(line);
        if (problem) onProblem(problem);
      },
      onStatus,
    });
  },
};
