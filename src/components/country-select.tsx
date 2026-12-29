import { useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useCopy } from "@/components/desk-ui";
import { useI18n } from "@/lib/i18n";
import { countryName, countryOptions, matchCountry } from "@/lib/trending/countries";
import type { TrendSource } from "@/lib/trending/types";
import { cn } from "@/lib/utils";

/** A country list the user can search by typing the name in Arabic or English (DECISIONS.md #63). */
export function CountrySelect({
  source,
  value,
  onChange,
  all,
  label,
}: {
  source: TrendSource;
  value: string;
  onChange: (code: string) => void;
  /** The choice for no single country */
  all: { value: string; name: string };
  label: string;
}) {
  const c = useCopy();
  const { lang } = useI18n();
  const [open, setOpen] = useState(false);
  const options = useMemo(() => countryOptions(source, lang), [source, lang]);
  const row = (code: string, name: string) => (
    <CommandItem
      key={code}
      value={code}
      onSelect={() => {
        onChange(code);
        setOpen(false);
      }}
    >
      <Check className={cn(value !== code && "invisible")} />
      {name}
    </CommandItem>
  );
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-label={label}
          className="h-9 w-full justify-between bg-card px-3 font-normal text-foreground"
        >
          <span className="truncate">
            {value === all.value ? all.name : countryName(value, lang)}
          </span>
          <ChevronDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-0">
        <Command
          filter={(code, typed) => (code === all.value ? 0 : matchCountry(code, typed))}
          label={label}
        >
          <CommandInput placeholder={c("اكتب اسم البلد…", "Type a country name…")} />
          <CommandList>
            <CommandEmpty>
              {c(
                "لا يوجد بلد بهذا الاسم في هذا المصدر.",
                "This source has no country by that name.",
              )}
            </CommandEmpty>
            <CommandGroup>
              {row(all.value, all.name)}
              {options.map((o) => row(o.code, o.name))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
