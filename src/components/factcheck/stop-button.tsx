import { useState } from "react";
import { Square } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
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

/** Stops a check that is queued, running or waiting (DECISIONS.md #48). Asks first: a stopped
 * check can be started again, but not continued. */
export function StopButton({ onStop }: { onStop: () => Promise<void> }) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const [open, setOpen] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function stop() {
    setStopping(true);
    setError(null);
    try {
      await onStop(); // the screen then updates by itself, and this button goes away
      setOpen(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setStopping(false);
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (stopping) return;
        setError(null);
        setOpen(next);
      }}
    >
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="sm" className="shrink-0 hover:text-destructive">
          <Square className="fill-current" />
          {c("إيقاف", "Stop")}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent dir={lang === "ar" ? "rtl" : "ltr"}>
        <AlertDialogHeader className="text-start sm:text-start">
          <AlertDialogTitle>{c("إيقاف هذا الفحص؟", "Stop this check?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {c(
              "لن يصدر حكم ولا تقرير، ولا يمكن إكماله من حيث توقف. يمكنك بدء فحص جديد للادعاء نفسه.",
              "There will be no verdict or report, and it can't continue from where it stopped. You can start a new check of the same claim.",
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {error && (
          <p role="alert" dir="auto" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <AlertDialogFooter className="gap-2 sm:space-x-0">
          <AlertDialogCancel disabled={stopping}>
            {c("متابعة الفحص", "Keep checking")}
          </AlertDialogCancel>
          <AlertDialogAction
            disabled={stopping}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={(e) => {
              e.preventDefault(); // stay open until it worked, or to show why it didn't
              void stop();
            }}
          >
            {stopping ? c("يتوقف…", "Stopping…") : c("أوقف الفحص", "Stop the check")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
