import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { Loader2, Send } from "lucide-react";
import { useCopy } from "@/components/desk-ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useI18n, type TKey } from "@/lib/i18n";
import type { ClaimRow } from "@/lib/session";
import {
  answerQuestion,
  isFinished,
  spanText,
  type Person,
  type TeamAnswer,
} from "@/lib/team-assistant/answer";
import { understandQuestion } from "@/lib/team-assistant/server.functions";

const SHOWN = 5;
type Message = { question: string; answer?: TeamAnswer; failed?: boolean };

/** Answers a manager's questions about the team's checks (DECISIONS.md #64). */
export function TeamAssistant({
  claims,
  profiles,
  me,
  ready,
}: {
  claims: ClaimRow[];
  profiles: Person[];
  me: string | undefined;
  /** The checks and names are loaded */
  ready: boolean;
}) {
  const c = useCopy();
  const understand = useServerFn(understandQuestion);
  const [text, setText] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const end = useRef<HTMLDivElement>(null);
  const ask = useMutation({
    mutationFn: ({ question, earlier }: { question: string; earlier: string[] }) =>
      understand({
        data: {
          question,
          earlier,
          today: format(new Date(), "yyyy-MM-dd"),
        },
      }),
    onSuccess: (filters) => finish({ answer: answerQuestion(filters, { claims, profiles, me }) }),
    onError: () => finish({ failed: true }),
  });
  const finish = (result: Partial<Message>) =>
    setMessages((all) => all.map((m, i) => (i === all.length - 1 ? { ...m, ...result } : m)));
  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const question = text.trim();
    if (!question || ask.isPending || !ready) return;
    setText("");
    ask.mutate({ question, earlier: messages.map((m) => m.question).slice(-3) });
    setMessages((all) => [...all, { question }]);
  }

  return (
    <div className="rounded-2xl border border-border bg-ink p-5 text-white">
      <h2 className="mb-3 font-bold">{c("مساعد نشاط الفريق", "Team activity assistant")}</h2>
      <div className="mb-3 max-h-96 space-y-3 overflow-y-auto text-sm" aria-live="polite">
        {!messages.length && (
          <p className="text-white/55">
            {c(
              "اسأل عن فحوصات الفريق، مثل: ماذا فعل أحمد هذا الأسبوع؟ أو: من أنجز أكثر الفحوصات الشهر الماضي؟",
              "Ask about the team's checks, for example: What did Ahmed do this week? Or: Who did the most checks last month?",
            )}
          </p>
        )}
        {messages.map((message, i) => (
          <div key={i} className="space-y-1.5">
            <p className="font-semibold text-primary" dir="auto">
              {message.question}
            </p>
            {message.answer ? (
              <Answer answer={message.answer} />
            ) : message.failed ? (
              <p className="text-white/80">
                {c(
                  "تعذّر الوصول إلى المساعد. تأكد من أن الخادم يعمل ثم حاول مرة أخرى.",
                  "The assistant could not be reached. Check that the server is running and try again.",
                )}
              </p>
            ) : (
              <p className="flex items-center gap-2 text-white/60">
                <Loader2 className="size-4 animate-spin" />
                {c("يقرأ السؤال…", "Reading the question…")}
              </p>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={submit} className="flex gap-2">
        <Input
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={500}
          aria-label={c("سؤالك", "Your question")}
          placeholder={c("اكتب سؤالاً...", "Type a question...")}
          className="h-10 border-white/15 bg-white/10 text-white placeholder:text-white/40"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!text.trim() || ask.isPending || !ready}
          aria-label={c("إرسال", "Send")}
        >
          <Send className="size-4" />
        </Button>
      </form>
      <p className="mt-3 text-xs text-white/50">
        {c(
          "يحسب فقط الفحوصات التي يمكن لحسابك رؤيتها: فحوصاتك والفحوصات المنشورة. يُرسل نص السؤال إلى OpenAI لفهمه.",
          "Counts only the checks your account can see: yours and published ones. The question's text is sent to OpenAI to understand it.",
        )}
      </p>
    </div>
  );
}

function Answer({ answer }: { answer: TeamAnswer }) {
  const c = useCopy();
  const { t, lang } = useI18n();
  const [all, setAll] = useState(false);
  if (answer.kind === "not_understood")
    return (
      <p className="text-white/80">
        {c(
          "يمكنني فقط الإجابة عن فحوصات الفريق: من أجراها، ومتى، وعن أي موضوع، وما نتيجتها. جرّب صياغة السؤال بطريقة أخرى.",
          "I can only answer about the team's checks: who did them, when, on what topic and with what verdict. Try asking in another way.",
        )}
      </p>
    );
  if (answer.kind === "unknown_person")
    return (
      <p className="text-white/80">
        {c("لا يوجد في الفريق شخص باسم ", "Nobody in the team is called ")}
        <bdi>{answer.name}</bdi>.
      </p>
    );
  const { claims, people } = answer;
  const name = (p: Person | null) =>
    p?.full_name || p?.email || c("عضو غير معروف", "Unknown member");
  const verdict = (v: string) => t(`v.${v}` as TKey);
  const span = spanText(answer.from, answer.to, lang) ?? c("كل الفترات", "All time");
  const shown = all ? claims : claims.slice(0, SHOWN);
  return (
    <div className="space-y-1.5 text-white/80">
      <p className="text-xs text-white/55">
        <bdi>
          {people.length ? people.map(name).join(c("، ", ", ")) : c("كل الفريق", "Whole team")}
        </bdi>
        {" · "}
        <bdi>{span}</bdi>
      </p>
      <p className="font-semibold text-white">
        {claims.length
          ? c(`عدد الفحوصات: ${claims.length}`, `Checks: ${claims.length}`)
          : c(
              "لا توجد فحوصات مطابقة يمكن لحسابك رؤيتها.",
              "No matching checks that your account can see.",
            )}
      </p>
      {answer.verdicts.length > 0 && (
        <p>{answer.verdicts.map(([v, n]) => `${verdict(v)}: ${n}`).join(" · ")}</p>
      )}
      {answer.byPerson && answer.byPerson.length > 0 && (
        <ul>
          {answer.byPerson.map(([person, n], i) => (
            <li key={person?.id ?? i}>
              <bdi>{name(person)}</bdi>: {n}
            </li>
          ))}
        </ul>
      )}
      {shown.length > 0 && (
        <ul className="space-y-1">
          {shown.map((claim) => (
            <li key={claim.id} className="flex min-w-0 items-baseline gap-2">
              <Link
                to="/history/$id"
                params={{ id: claim.id }}
                className="min-w-0 truncate underline underline-offset-4 hover:text-white"
                dir="auto"
              >
                {claim.claim_text || c("ادعاء بصورة فقط", "Image-only claim")}
              </Link>
              <span className="shrink-0 text-xs text-white/55">
                {claim.verdict
                  ? verdict(claim.verdict)
                  : isFinished(claim)
                    ? c("بلا حكم", "No verdict")
                    : claim.status === "failed"
                      ? c("فشل", "Failed")
                      : claim.status === "cancelled"
                        ? c("أُلغي", "Cancelled")
                        : c("لم يكتمل", "Not finished")}
              </span>
            </li>
          ))}
        </ul>
      )}
      {claims.length > SHOWN && (
        <button
          type="button"
          className="text-xs underline underline-offset-4 hover:text-white"
          onClick={() => setAll(!all)}
        >
          {all ? c("عرض أقل", "Show fewer") : c("عرض الكل", "Show all")}
        </button>
      )}
    </div>
  );
}
