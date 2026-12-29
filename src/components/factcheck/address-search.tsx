import { useId, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { lookupAddress } from "@/lib/factcheck.functions";
import { mapLinks } from "@/lib/factcheck/map-links";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const answer = z.object({
  results: z.array(
    z.object({ display_name: z.string(), latitude: z.number(), longitude: z.number() }),
  ),
});
type Place = z.infer<typeof answer>["results"][number];

/** Finds an address or place name on the map, to compare with the photo (DECISIONS.md #57). It
 * searches only when asked, as OpenStreetMap's policy requires. */
export function AddressSearch({ className }: { className?: string }) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const id = useId();
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [places, setPlaces] = useState<Place[] | null>(null);

  async function search(event: React.FormEvent) {
    event.preventDefault();
    if (address.trim().length < 3 || busy) return;
    setBusy(true);
    setFailed(false);
    setPlaces(null);
    try {
      setPlaces(answer.parse(await lookupAddress({ data: { address: address.trim() } })).results);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cn("space-y-2 text-sm", className)}>
      <form onSubmit={(e) => void search(e)} className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1 space-y-1">
          <Label htmlFor={id}>{c("عنوان أو اسم مكان", "Address or place name")}</Label>
          <Input
            id={id}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={200}
            dir="auto"
          />
        </div>
        <Button type="submit" variant="outline" disabled={busy || address.trim().length < 3}>
          {busy ? <Loader2 className="animate-spin motion-reduce:animate-none" /> : <Search />}
          {c("بحث", "Search")}
        </Button>
      </form>
      {failed && (
        <p role="alert" className="text-destructive">
          {c(
            "تعذر البحث عن العنوان. حاول مرة أخرى بعد قليل.",
            "The address search failed. Try again in a moment.",
          )}
        </p>
      )}
      {places?.length === 0 && (
        <p>{c("لم يُعثر على هذا العنوان.", "No place found for this address.")}</p>
      )}
      {!!places?.length && (
        <>
          <ol className="space-y-2">
            {places.map((p) => (
              <li
                key={`${p.latitude},${p.longitude}`}
                className="flex flex-wrap items-center gap-1.5 text-xs"
              >
                <span dir="auto" className="basis-full font-medium">
                  {p.display_name}
                </span>
                <bdi dir="ltr" className="text-muted-foreground">
                  {p.latitude.toFixed(5)}, {p.longitude.toFixed(5)}
                </bdi>
                {mapLinks({ lat: p.latitude, lon: p.longitude, tools: [] }).map(
                  ([ar, en, href]) => (
                    <a
                      key={en}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full border px-2 py-0.5 text-primary underline-offset-2 hover:underline"
                    >
                      {c(ar, en)}
                    </a>
                  ),
                )}
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground" dir="ltr">
            <a
              href="https://www.openstreetmap.org/copyright"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
            >
              © OpenStreetMap contributors
            </a>
          </p>
        </>
      )}
    </div>
  );
}
