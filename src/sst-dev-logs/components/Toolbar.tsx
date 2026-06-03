import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Collapse } from "../../components/ui/Collapse";
import { Chip } from "../../components/ui/Chip";
import { Segmented } from "../../components/ui/Segmented";
import { Select } from "../../components/ui/Select";
import { TextInput } from "../../components/ui/TextInput";
import { DISPLAY_FIELDS } from "../displayFields";
import {
  FILTER_KEYS,
  FILTER_OPS,
  isActiveRule,
  type FilterCombinator,
  type FilterKey,
  type FilterOp,
  type FilterRule,
} from "../filters";
import type { LogViewerViewModel } from "../useLogViewerViewModel";

/** Display toggles + collapsible filter and custom-label builders. */
export function Toolbar({ vm }: { vm: LogViewerViewModel }) {
  const [showFilters, setShowFilters] = useState(false);
  const [showLabels, setShowLabels] = useState(false);
  const activeRules = vm.rules.filter(isActiveRule).length;
  const activeLabels = vm.customLabels.filter((l) => l.expr.trim() !== "").length;

  return (
    <div className="border-b border-line-soft px-4 py-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 font-mono text-xs text-fg-faint">Show</span>
        {DISPLAY_FIELDS.map((f) => (
          <Chip
            key={f.key}
            label={f.label}
            active={vm.display[f.key]}
            onClick={() => vm.toggleField(f.key)}
          />
        ))}
        <button
          type="button"
          onClick={vm.resetDisplay}
          className="cursor-pointer px-1 font-mono text-xs text-fg-faint underline transition hover:text-fg-dim"
        >
          reset
        </button>

        <span className="ml-auto" />
        <Button
          variant={showLabels || activeLabels ? "primary" : "secondary"}
          onClick={() => setShowLabels((v) => !v)}
        >
          Labels{activeLabels ? ` (${activeLabels})` : ""}
        </Button>
        <Button
          variant={showFilters || activeRules ? "primary" : "secondary"}
          onClick={() => setShowFilters((v) => !v)}
        >
          Filters{activeRules ? ` (${activeRules})` : ""}
        </Button>
      </div>

      <Collapse open={showLabels}>
        <LabelPanel vm={vm} />
      </Collapse>
      <Collapse open={showFilters}>
        <FilterPanel vm={vm} />
      </Collapse>
    </div>
  );
}

/** Editor for custom dot-path labels (e.g. `event.input.rawPath`). */
function LabelPanel({ vm }: { vm: LogViewerViewModel }) {
  return (
    <div className="mt-2.5 flex flex-col gap-2 border-t border-line-soft pt-2.5">
      <p className="font-mono text-xs text-fg-faint">
        Pull a value from each invocation with a dot-path. <code>event</code>{" "}
        is the invocation root — e.g. <code>event.input.rawPath</code>.
      </p>

      {vm.customLabels.map((label) => (
        <div key={label.id} className="animate-row-in flex items-center gap-2">
          <TextInput
            className="flex-1"
            value={label.expr}
            placeholder="event.input.rawPath"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => vm.updateCustomLabel(label.id, e.target.value)}
          />
          <button
            type="button"
            onClick={() => vm.removeCustomLabel(label.id)}
            title="Remove label"
            className="cursor-pointer rounded-sm border border-line px-2 py-1.5 font-mono text-xs text-fg-faint transition hover:border-error hover:text-error"
          >
            ✕
          </button>
        </div>
      ))}

      <div>
        <Button variant="secondary" onClick={vm.addCustomLabel}>
          + Add label
        </Button>
      </div>
    </div>
  );
}

function FilterPanel({ vm }: { vm: LogViewerViewModel }) {
  return (
    <div className="mt-2.5 flex flex-col gap-2 border-t border-line-soft pt-2.5">
      {vm.rules.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-fg-faint">Match</span>
          <Segmented<FilterCombinator>
            value={vm.combinator}
            options={[
              { value: "and", label: "ALL (AND)" },
              { value: "or", label: "ANY (OR)" },
            ]}
            onChange={vm.setCombinator}
          />
        </div>
      )}

      {vm.rules.map((rule) => (
        <RuleRow
          key={rule.id}
          rule={rule}
          onChange={(patch) => vm.updateRule(rule.id, patch)}
          onRemove={() => vm.removeRule(rule.id)}
        />
      ))}

      <div className="flex items-center gap-2">
        <Button variant="secondary" onClick={vm.addRule}>
          + Add filter
        </Button>
        {vm.rules.length > 0 && (
          <button
            type="button"
            onClick={vm.clearRules}
            className="cursor-pointer px-1 font-mono text-xs text-fg-faint underline transition hover:text-fg-dim"
          >
            clear all
          </button>
        )}
      </div>
    </div>
  );
}

function RuleRow(props: {
  rule: FilterRule;
  onChange: (patch: Partial<Pick<FilterRule, "key" | "op" | "value" | "expr">>) => void;
  onRemove: () => void;
}) {
  const { rule, onChange, onRemove } = props;
  return (
    <div className="animate-row-in flex items-center gap-2">
      <Select value={rule.key} onChange={(e) => onChange({ key: e.target.value as FilterKey })}>
        {FILTER_KEYS.map((k) => (
          <option key={k.key} value={k.key}>
            {k.label}
          </option>
        ))}
      </Select>
      {rule.key === "custom" && (
        <TextInput
          className="flex-1"
          value={rule.expr ?? ""}
          placeholder="event.input.rawPath"
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          onChange={(e) => onChange({ expr: e.target.value })}
        />
      )}
      <Select value={rule.op} onChange={(e) => onChange({ op: e.target.value as FilterOp })}>
        {FILTER_OPS.map((o) => (
          <option key={o.op} value={o.op}>
            {o.label}
          </option>
        ))}
      </Select>
      <TextInput
        className="flex-1"
        value={rule.value}
        placeholder="value…"
        onChange={(e) => onChange({ value: e.target.value })}
      />
      <button
        type="button"
        onClick={onRemove}
        title="Remove filter"
        className="cursor-pointer rounded-sm border border-line px-2 py-1.5 font-mono text-xs text-fg-faint transition hover:border-error hover:text-error"
      >
        ✕
      </button>
    </div>
  );
}
