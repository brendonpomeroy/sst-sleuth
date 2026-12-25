/**
 * Repository for the activity firehose — the unified feed of *all* events from
 * both seams. It owns a dedicated `/socket` connection (tapped raw, so the
 * board's connection is untouched) and shares the `/stream` source with the
 * problems banner. Each frame/line is normalized into an `ActivityEvent` and
 * handed up with a single monotonic sequence so the two feeds interleave in a
 * stable order.
 */

import { SstDevLogClient } from "./client";
import { streamSource } from "./streamSource";
import {
  socketEventToActivities,
  streamLineToActivity,
  type ActivityEvent,
} from "./activityEvents";
import type { ConnectionStatus } from "./types";

export interface ActivityHandlers {
  onEvents: (events: ActivityEvent[]) => void;
  onSocketStatus?: (status: ConnectionStatus) => void;
  onStreamStatus?: (status: ConnectionStatus) => void;
}

export interface ActivityRepository {
  connect(handlers: ActivityHandlers): Promise<() => void>;
}

export const tauriActivityRepository: ActivityRepository = {
  async connect({ onEvents, onSocketStatus, onStreamStatus }) {
    let seq = 0;
    const nextSeq = () => seq++;
    const now = () => Date.now();

    // Dedicated socket tap for the firehose — separate from the board's client.
    const socket = new SstDevLogClient();
    const unsubRaw = socket.subscribeRaw((evt) => {
      const events = socketEventToActivities(evt, nextSeq, now());
      if (events.length) onEvents(events);
    });
    const unsubSnapshot = socket.subscribe((snap) => onSocketStatus?.(snap.status));
    socket.start();

    // Shared /stream source (ref-counted with the problems banner).
    const unsubStream = streamSource.subscribe({
      onLine: (line) => {
        const event = streamLineToActivity(line, nextSeq(), now());
        if (event) onEvents([event]);
      },
      onStatus: (status) => onStreamStatus?.(status),
    });

    return () => {
      unsubRaw();
      unsubSnapshot();
      socket.stop();
      unsubStream();
    };
  },
};
