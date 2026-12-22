import { cn } from "@/lib/utils";
import { useI18n, type TKey } from "@/lib/i18n";
import { LABELS, type Label } from "@/lib/factcheck/types";

// Full class names, so Tailwind generates them
const SELECTED: Record<Label, string> = {
  false: "bg-verdict-false",
  altered: "bg-verdict-altered",
  misleading: "bg-verdict-misleading",
  missing_context: "bg-verdict-missing-context",
  true: "bg-verdict-true",
  satire: "bg-verdict-satire",
};

/** Fatabyyano's six labels, for the verdicts a human gives. */
export function LabelPicker({
  value,
  onChange,
}: {
  value: Label | null;
  onChange: (l: Label) => void;
}) {
  const { t } = useI18n();
  return (
    <div role="radiogroup" className="flex flex-wrap gap-2">
      {LABELS.map((label) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={value === label}
          onClick={() => onChange(label)}
          className={cn(
            "rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition",
            value === label
              ? `${SELECTED[label]} text-white ring-transparent`
              : "bg-card ring-border hover:ring-primary/50",
          )}
        >
          {t(`v.${label}` as TKey)}
        </button>
      ))}
    </div>
  );
}
