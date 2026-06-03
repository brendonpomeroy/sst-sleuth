import { useEffect, useState } from "react";

/** How long the magnifier scans + settles before the splash fades (ms). */
const SCAN_MS = 3400;
/** Beat to let the settled glass sit before the fade begins (ms). */
const PAUSE_MS = 450;
/** Cross-fade duration to reveal the app underneath (ms). */
const FADE_MS = 650;

/**
 * Animated launch splash: an orange magnifying glass sweeps across the Sleuth
 * cloud as if investigating it, settles back into its resting spot, pauses,
 * then the whole overlay fades out to reveal the app rendered beneath it.
 *
 * Presentational only — it owns nothing but its own fade timing and calls
 * `onFinish` once it has faded away so the parent can unmount it.
 */
export function SplashScreen({ onFinish }: { onFinish: () => void }) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const fade = setTimeout(() => setLeaving(true), SCAN_MS + PAUSE_MS);
    const done = setTimeout(onFinish, SCAN_MS + PAUSE_MS + FADE_MS);
    return () => {
      clearTimeout(fade);
      clearTimeout(done);
    };
  }, [onFinish]);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-7 bg-canvas"
      style={{
        opacity: leaving ? 0 : 1,
        transition: `opacity ${FADE_MS}ms ease`,
        // mirror the body's investigative haze so the splash feels in-app
        backgroundImage:
          "radial-gradient(900px 500px at 78% -8%, var(--spot), transparent 60%)," +
          "radial-gradient(700px 600px at 0% 0%, var(--bg-grad-1), transparent 55%)," +
          "linear-gradient(var(--bg-grad-2), var(--bg))",
      }}
      aria-hidden={leaving}
    >
      <svg
        viewBox="0 0 256 256"
        className="h-44 w-44 drop-shadow-[0_12px_28px_rgba(0,0,0,0.45)]"
        role="img"
        aria-label="Sleuth is starting up"
      >
        {/* The orange cloud being investigated — solid and static. */}
        <path
          d="M74 168 a42 42 0 0 1 -4 -83.6 a52 52 0 0 1 100.5 -12 a38 38 0 0 1 9.5 95.6 Z"
          fill="var(--accent)"
        />

        {/* The magnifier orbits the cloud, then settles in its resting cutout. */}
        <g className="sleuth-glass">
          {/* Background-colored cutout that travels with the glass — recreates
              the logo's knockout gap so the orange glass reads against the
              orange cloud, without needing an animated mask. */}
          <g stroke="var(--bg)" fill="var(--bg)" strokeLinecap="round">
            <circle cx="166" cy="148" r="33" strokeWidth="25" />
            <line x1="190" y1="172" x2="214" y2="196" strokeWidth="27" />
          </g>
          {/* The orange magnifying glass itself. */}
          <g fill="none" stroke="var(--accent)" strokeLinecap="round">
            <circle cx="166" cy="148" r="33" strokeWidth="15" />
            <line x1="190" y1="172" x2="214" y2="196" strokeWidth="17" />
          </g>
        </g>
      </svg>

      <div className="flex flex-col items-center gap-3">
        <span className="font-ui text-2xl font-semibold tracking-tight text-fg">
          Sleuth
        </span>
        <span className="flex items-center gap-1 font-mono text-xs uppercase tracking-[0.2em] text-fg-faint">
          Investigating
          <span className="sleuth-dot">.</span>
          <span className="sleuth-dot">.</span>
          <span className="sleuth-dot">.</span>
        </span>
      </div>
    </div>
  );
}
