/**
 * Model + parser for the `sst dev` `/stream` NDJSON feed.
 *
 * This is the **only** place that understands the `/stream` wire protocol — the
 * counterpart to `client.ts` for the `/socket` WebSocket. The Rust transport
 * (`sst_stream.rs`) forwards each raw NDJSON line verbatim; we parse and
 * validate it here, at the repository edge, exactly like a Zod parse of an HTTP
 * response.
 *
 * `/stream` carries the CLI's entire internal event bus as `{ type, event }`,
 * where `type` is the Go struct name (e.g. `aws.FunctionErrorEvent`) and `event`
 * is that struct serialized with **PascalCase** field names — except a few with
 * explicit json tags (`errorType`/`errorMessage`/`trace`). We tolerate both
 * casings so a serializer tweak upstream can't silently blind us.
 *
 * We surface only the events the `/socket` feed structurally cannot show: the
 * "problems" with no invocation to attach to — bootstrap/runtime errors and
 * build failures. Everything else on the bus is ignored here.
 */

/**
 * A problem the case board can't show via `/socket`.
 *
 * `runtime-error` with `bootstrap: true` is the headline case: a handler that
 * throws at *import* time (e.g. `awslambda.streamifyResponse is not a function`)
 * never produces an invocation, so `/socket` drops it. `build-error` is an
 * esbuild/compile failure — also invocation-less.
 */
export type StreamProblem =
  | {
      kind: "runtime-error";
      /** Stable key for dedup across re-sends. */
      id: string;
      /** Logical function id (the short construct name, not the full URN). */
      functionId: string;
      /** Request id, or null for a bootstrap/init failure with no invocation. */
      requestId: string | null;
      errorType: string;
      errorMessage: string;
      /** Stack/trace lines, best-effort. */
      trace: string[];
      /** True when the failure happened before any invocation (init/import). */
      bootstrap: boolean;
    }
  | {
      kind: "build-error";
      id: string;
      functionId: string;
      /** esbuild error messages. */
      errors: string[];
    };

/** `/stream` envelope: `{ type, event }`. The event body is validated per-type. */
interface Envelope {
  type: string;
  event: Record<string, unknown>;
}

/** Structural guard for the `{ type, event }` envelope from untrusted IPC input. */
function asEnvelope(json: unknown): Envelope | null {
  if (typeof json !== "object" || json === null) return null;
  const { type, event } = json as Record<string, unknown>;
  if (typeof type !== "string") return null;
  if (typeof event !== "object" || event === null) return null;
  return { type, event: event as Record<string, unknown> };
}

/** First present key among `names`, else undefined — tolerates Pascal/camel casing. */
function pick(event: Record<string, unknown>, ...names: string[]): unknown {
  for (const n of names) {
    if (event[n] != null) return event[n];
  }
  return undefined;
}

function asString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function asStringArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

/**
 * Parse one raw NDJSON line into a `StreamProblem`, or `null` if the line is
 * malformed or an event type we don't surface. Never throws.
 */
export function parseStreamLine(raw: string): StreamProblem | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }

  const env = asEnvelope(json);
  if (!env) return null;
  const { type, event } = env;

  switch (type) {
    case "aws.FunctionErrorEvent": {
      const functionId = asString(pick(event, "FunctionID", "functionId")) ?? "unknown";
      const requestId = asString(pick(event, "RequestID", "requestId")) ?? "";
      const errorType = asString(pick(event, "errorType", "ErrorType")) ?? "Error";
      const errorMessage = asString(pick(event, "errorMessage", "ErrorMessage")) ?? "";
      const trace = asStringArray(pick(event, "trace", "Trace"));
      // An empty (or literal "init") request id means the handler failed to load
      // before any invocation — precisely the case `/socket` can't represent.
      const bootstrap = requestId === "" || requestId === "init";
      return {
        kind: "runtime-error",
        id: `err:${functionId}:${requestId}:${errorType}:${errorMessage}`,
        functionId,
        requestId: requestId === "" ? null : requestId,
        errorType,
        errorMessage,
        trace,
        bootstrap,
      };
    }

    case "aws.FunctionBuildEvent": {
      const functionId = asString(pick(event, "FunctionID", "functionId")) ?? "unknown";
      const errors = asStringArray(pick(event, "Errors", "errors"));
      if (errors.length === 0) return null; // a build *success* carries no errors
      return {
        kind: "build-error",
        id: `build:${functionId}:${errors.join("|").slice(0, 120)}`,
        functionId,
        errors,
      };
    }

    default:
      return null;
  }
}
