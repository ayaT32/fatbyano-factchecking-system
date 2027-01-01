import { useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n";
import { getSource } from "@/lib/factcheck/source";
import { cn } from "@/lib/utils";

/** The bin button of a claim in a history, with a confirmation: deleting can't be undone (#50). */
export function DeleteClaim({
  id,
  title,
  className,
  onDeleted,
}: {
  id: string;
  title: string;
  className?: string;
  onDeleted?: () => void;
}): ReactNode {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const queries = useQueryClient();
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function remove() {
    setDeleting(true);
    setError(null);
    try {
      await getSource().remove(id);
      setOpen(false);
      onDeleted?.();
      // The pages that list claims and reports
      void queries.invalidateQueries({ queryKey: ["claims"] });
      void queries.invalidateQueries({ queryKey: ["reports"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (deleting) return;
        setError(null);
        setOpen(next);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("size-8 text-muted-foreground hover:text-destructive", className)}
          aria-label={`${c("حذف الادعاء", "Delete claim")}: ${title}`}
          title={c("حذف الادعاء", "Delete claim")}
        >
          <Trash2 />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {c("حذف هذا الادعاء نهائيًا؟", "Delete this claim for good?")}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2">
              <p className="line-clamp-2 font-medium text-foreground" dir="auto">
                {title}
              </p>
              <p>
                {c(
                  "سيُحذف الادعاء ومصادره وقراراته وتقريره وصورته. لا يمكن التراجع عن ذلك.",
                  "This deletes the claim with its sources, decisions, report and image. It can't be undone.",
                )}
              </p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" className="text-sm text-destructive" dir="auto">
            {error}
          </p>
        )}
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <AlertDialogCancel disabled={deleting}>{c("إلغاء", "Cancel")}</AlertDialogCancel>
          <Button variant="destructive" disabled={deleting} onClick={() => void remove()}>
            {deleting ? c("يُحذف…", "Deleting…") : c("حذف", "Delete")}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
