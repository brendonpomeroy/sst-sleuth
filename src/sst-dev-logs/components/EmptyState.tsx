import { BrandMark } from "../../components/BrandMark";

/**
 * Shown when the evidence feed is empty. Voice: dry and noir in the label,
 * precise and technical in the instruction — never cutesy.
 */
export function EmptyState({ title, hint }: { title: string; hint: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <BrandMark className="h-12 w-12 text-fg-faint opacity-40" />
      <p className="font-ui text-base text-fg-dim">{title}</p>
      <p className="max-w-sm font-mono text-xs text-fg-faint">{hint}</p>
    </div>
  );
}
