/**
 * Sleuth brand mark — an orange cloud with a magnifying glass sitting in a
 * knocked-out cutout, so the glass reads as a separate object.
 * Inherits `currentColor`, so colour it with a text utility (e.g. `text-accent`).
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 256 256" className={className} role="img" aria-label="Sleuth">
      {/* Knockout: removes a dilated magnifying-glass silhouette from the cloud,
          leaving a gap so the glass below reads as its own shape. */}
      <mask id="sleuth-knock">
        <rect width="256" height="256" fill="#fff" />
        <g fill="#000" stroke="#000" strokeLinecap="round">
          <circle cx="166" cy="148" r="48" />
          <line x1="196" y1="178" x2="224" y2="206" strokeWidth="32" />
        </g>
      </mask>

      {/* Cloud, with the magnifying glass cut out */}
      <path
        d="M74 168 a42 42 0 0 1 -4 -83.6 a52 52 0 0 1 100.5 -12 a38 38 0 0 1 9.5 95.6 Z"
        fill="currentColor"
        mask="url(#sleuth-knock)"
      />

      {/* Magnifying glass sitting in the cutout */}
      <g fill="none" stroke="currentColor" strokeLinecap="round">
        <circle cx="166" cy="148" r="33" strokeWidth="15" />
        <line x1="190" y1="172" x2="214" y2="196" strokeWidth="17" />
      </g>
    </svg>
  );
}
