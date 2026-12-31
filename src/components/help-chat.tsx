import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { Loader2, MessageCircleQuestion, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetClose, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { HELP_PAGES } from "@/lib/help-chat/guide";
import { askHelp, type HelpAnswer } from "@/lib/help-chat/server.functions";
import { useI18n } from "@/lib/i18n";

type Message = { question: string; reply?: HelpAnswer; failed?: boolean };

const EXAMPLES = [
  { ar: "كيف أفحص صورة؟", en: "How do I check an image?" },
  { ar: "ما الفرق بين «فحص كامل» و«بحث فقط»؟", en: "Full fact-check or Research only?" },
  { ar: "كيف أحذف ادعاءً؟", en: "How do I delete a claim?" },
];

/** The help chatbot: slides in from the side opposite the menu and leaves the page usable, so its
 * steps can be followed while reading them (DECISIONS.md #67). */
export function HelpChat({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { lang } = useI18n();
  const c = (ar: string, en: string) => (lang === "ar" ? ar : en);
  const page = useLocation({ select: (l) => l.pathname });
  const send = useServerFn(askHelp);
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const finish = (result: Partial<Message>) =>
    setMessages((all) => all.map((m, i) => (i === all.length - 1 ? { ...m, ...result } : m)));
  const ask = useMutation({
    mutationFn: (question: string) =>
      send({
        data: {
          question,
          history: messages
            .flatMap((m) => (m.reply ? [{ question: m.question, answer: m.reply.answer }] : []))
            .slice(-4),
          language: lang === "ar" ? "ar" : "en",
          // A claim's id stays out of what is sent to the model
          page: `/${page.split("/")[1] ?? ""}`.slice(0, 100),
        },
      }),
    onSuccess: (reply) => finish({ reply }),
    onError: () => finish({ failed: true }),
  });
  useEffect(() => {
    if (open && messages.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [messages, open]);

  function submit(question: string) {
    question = question.trim();
    if (!question || ask.isPending) return;
    setText("");
    ask.mutate(question);
    setMessages((all) => [...all, { question }]);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        side={lang === "ar" ? "left" : "right"}
        aria-describedby={undefined}
        // The page beside the chat can be used without closing it
        onInteractOutside={(e) => e.preventDefault()}
        className="no-print flex w-full flex-col gap-0 p-0 sm:max-w-sm [&>button]:hidden"
      >
        <header className="flex items-center gap-2 border-b border-border px-4 py-3">
          <MessageCircleQuestion className="size-5 text-primary" />
          <SheetTitle className="flex-1 text-base">{c("المساعد", "Help")}</SheetTitle>
          {/* The child selector above hides only the panel's own close button */}
          <SheetClose
            aria-label={c("إغلاق", "Close")}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted"
          >
            <X className="size-4" />
          </SheetClose>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm leading-6" aria-live="polite">
          <p className="text-muted-foreground">
            {c(
              "اسألني عن استخدام النظام: الخطوات، والخيارات، ومعنى النتائج.",
              "Ask me about using the system: the steps, the options and what the results mean.",
            )}
          </p>
          {!messages.length && (
            <div className="flex flex-col items-start gap-2">
              {EXAMPLES.map((example) => (
                <button
                  key={example.en}
                  type="button"
                  onClick={() => submit(c(example.ar, example.en))}
                  className="rounded-full border border-border px-3 py-1.5 text-start hover:bg-muted"
                >
                  {c(example.ar, example.en)}
                </button>
              ))}
            </div>
          )}
          {messages.map((message, i) => (
            <div key={i} className="space-y-2">
              <p
                dir="auto"
                className="ms-auto w-fit max-w-[85%] break-words rounded-2xl bg-primary px-3 py-2 text-primary-foreground"
              >
                {message.question}
              </p>
              {message.reply ? (
                <>
                  <p
                    dir="auto"
                    className="w-fit max-w-[92%] whitespace-pre-line break-words rounded-2xl bg-muted px-3 py-2"
                  >
                    {message.reply.answer}
                  </p>
                  {message.reply.pages.map((to) => (
                    <Button key={to} asChild size="sm" variant="outline" className="me-2">
                      <Link to={to as "/check"}>
                        {c(HELP_PAGES[to]?.ar ?? to, HELP_PAGES[to]?.en ?? to)}
                      </Link>
                    </Button>
                  ))}
                </>
              ) : message.failed ? (
                <p role="alert" className="text-destructive">
                  {c(
                    "تعذّر الوصول إلى المساعد. تأكد من الاتصال ومن أن الخادم يعمل، ثم حاول مرة أخرى.",
                    "The assistant could not be reached. Check the connection and that the server is running, then try again.",
                  )}
                </p>
              ) : (
                <p role="status" className="flex items-center gap-2 text-muted-foreground">
                  <Loader2 className="size-4 animate-spin motion-reduce:animate-none" />
                  {c("يكتب…", "Writing…")}
                </p>
              )}
            </div>
          ))}
          <div ref={end} />
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            submit(text);
          }}
          className="border-t border-border p-3"
        >
          <div className="flex gap-2">
            <Input
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={500}
              dir="auto"
              aria-label={c("سؤالك", "Your question")}
              placeholder={c("اكتب سؤالك…", "Type your question…")}
            />
            <Button
              type="submit"
              size="icon"
              disabled={!text.trim() || ask.isPending}
              aria-label={c("إرسال", "Send")}
            >
              <Send className="size-4 rtl:-scale-x-100" />
            </Button>
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">
            {c(
              "إجابات آلية قد تخطئ. يُرسل سؤالك إلى OpenAI؛ لا تكتب فيه معلومات خاصة.",
              "Automatic answers can be wrong. Your question is sent to OpenAI; don't include private information.",
            )}
          </p>
        </form>
      </SheetContent>
    </Sheet>
  );
}
