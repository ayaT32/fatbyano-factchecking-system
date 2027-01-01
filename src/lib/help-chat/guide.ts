/** What the help chatbot knows about the app (DECISIONS.md #67). It answers only from this text, so
 * change it together with the screens. Names of tools, options and phases come from the app's own
 * lists; every other label is written as it appears: Arabic / English. */
import {
  AUTO_NAME,
  CHOICE_NAMES,
  CLAIM_TYPE_NAMES,
  OUTPUT_NAMES,
  PAUSE_TITLES,
  PHASE_STEP_NAMES,
  TOOL_NAMES,
} from "@/lib/factcheck/names";
import { DEFAULT_TOOLS } from "@/lib/factcheck/types";

type Pair = { ar: string; en: string };
export type HelpRole = "manager" | "fact_checker";

/** The pages the chatbot may offer as a button, and who can open them. */
export const HELP_PAGES: Record<string, Pair & { only?: HelpRole }> = {
  "/check": { ar: "فحص بالذكاء الاصطناعي", en: "AI fact-check" },
  "/history": { ar: "سجل الادعاءات", en: "Claims history" },
  "/reports": { ar: "التقارير", en: "Reports" },
  "/trending-topics": { ar: "المواضيع الرائجة", en: "Trending topics" },
  "/profile": { ar: "الملف الشخصي", en: "Profile" },
  "/how-it-works": { ar: "كيف يعمل", en: "How it works" },
  "/dashboard": { ar: "لوحة التحكم", en: "Dashboard", only: "fact_checker" },
  "/trends": { ar: "الرائج الآن", en: "Trending", only: "fact_checker" },
  "/management": { ar: "الإدارة", en: "Management", only: "manager" },
  "/team": { ar: "نشاط الفريق", en: "Team activity", only: "manager" },
  "/blocked-sites": { ar: "المواقع المحظورة", en: "Blocked sites", only: "manager" },
  "/analytics": { ar: "التحليلات", en: "Analytics", only: "manager" },
};

/** Only known pages that this person can open. */
export function helpPages(pages: string[], role: HelpRole): string[] {
  return [...new Set(pages)].filter((p) => {
    const page = Object.hasOwn(HELP_PAGES, p) ? HELP_PAGES[p] : undefined;
    return !!page && (!page.only || page.only === role);
  });
}

const name = (p: Pair) => `«${p.ar}» / "${p.en}"`;
const hinted = (p: Pair & { hintEn: string }) => `${name(p)}: ${p.hintEn}`;
const list = (lines: string[]) => lines.map((l) => `- ${l}`).join("\n");

export const HELP_GUIDE = `Labels are written «Arabic» / "English", as on the screen.

## Pages in the menu
${list(
  Object.entries(HELP_PAGES).map(
    ([path, p]) =>
      `${path}: ${name(p)}${p.only === "manager" ? " (managers only)" : p.only ? " (fact-checkers only)" : ""}`,
  ),
)}
For managers, /history is called «قاعدة البيانات الرئيسية» / "Master database". /profile opens from the person's name at the bottom of the menu. /how-it-works is a page with pictures of each step. The arrow at the top of the menu folds it and opens it again. The language button is at the bottom of the menu.

## Check a claim
1. Open /check and choose ${name(CLAIM_TYPE_NAMES.general)} or ${name(CLAIM_TYPE_NAMES.health)}. ${CLAIM_TYPE_NAMES.general.en}: ${CLAIM_TYPE_NAMES.general.hintEn}. ${CLAIM_TYPE_NAMES.health.en}: ${CLAIM_TYPE_NAMES.health.hintEn}. Each type has its own history.
2. Paste the claim as it appeared (text or link). To add an image press + then «إرفاق صورة» / "Attach image", or paste it into the box. PNG, JPG or WebP, up to 5 MB, one image. An image without text also works.
3. Optional: «تاريخ الادعاء» / "Claim date" checks the claim as of that day and uses only sources up to then. It can't be in the future.
4. Optional: + then «الأدوات» / "Tools" to switch tools on.
5. Optional: the menu beside the send button sets what the AI does and when it pauses.
6. Send with the arrow button or Enter (Shift+Enter makes a new line).
A check usually takes several minutes. The page can be closed; the check goes on and stays in the list beside the claim («سجل الادعاءات العامة» / "General claims history" or «سجل الادعاءات الصحية» / "Health claims history"). That list can be folded too.

## Tools
Always on, with nothing to switch: ${DEFAULT_TOOLS.map((t) => name(TOOL_NAMES[t])).join(" and ")}. All others start switched off, and most need an image:
${list(
  Object.entries(TOOL_NAMES)
    .filter(([id]) => !DEFAULT_TOOLS.includes(id as never))
    .map(([, tool]) => hinted(tool)),
)}

To check whether a photo was made or edited with AI, switch on ${name(TOOL_NAMES.image_checks)}: it gives scores and marks edited areas, shown to the person only. ${name(TOOL_NAMES.manipulation)} is a separate visual opinion that the AI agent uses in its own analysis.

## What the AI does (menu beside the send button)
${list(Object.values(OUTPUT_NAMES).map(hinted))}
When it pauses for the person (any can be ticked):
${list([...Object.values(CHOICE_NAMES).map(hinted), `None ticked = ${name(AUTO_NAME)}: ${AUTO_NAME.hintEn}`])}
"${CHOICE_NAMES.search.en}" is offered for general claims, and for health claims only with "${OUTPUT_NAMES.research.en}". "${CHOICE_NAMES.verdict.en}" is not offered with "${OUTPUT_NAMES.research.en}", because there is no AI verdict.
«المراجع الذكي» / "AI Reviewer" (in the + menu, on by default) checks each step and gives a second verdict.

## While a check runs
Steps: ${Object.values(PHASE_STEP_NAMES).map(name).join(", ")}.
- «إيقاف مؤقت» / "Pause" stops after the current step and keeps everything; «متابعة الفحص» / "Resume" goes on.
- «إيقاف» / "Stop" ends the check for good: no verdict or report. «ابدأ الفحص من جديد» / "Start again" makes a new check with the same text, image and settings, except the claim date.

## When a check waits for the person («بانتظار قرارك» / "Waiting for you")
- ${name(PAUSE_TITLES.search)}: a ticked source is used, an unticked one is not. The person can change the search words, add searches, or press «لا تُظهره مجدداً» / "Don't show again" on an unticked source for this page, the whole site in this claim, or the site in every claim (needs a reason and affects the whole team).
- ${name(PAUSE_TITLES.image)}: search again with another image, after cropping it («قصّ» / "Crop") or removing text («إزالة النص» / "Remove text"). «الصور» / "Photos" marks the photos inside a collage or screenshot so that each is searched on its own.
- ${name(PAUSE_TITLES.verdict)}, or the agent and the Reviewer disagree: «اعتماد الحكم» / "Confirm the verdict"; «غيّر الحكم» / "Change the label" or «أعطِ الحكم» / "Give the label" with a reason; «جولة إضافية بملاحظتي» / "One more round with my note" (once per claim).
A high-impact health claim waits for a person even in "${AUTO_NAME.en}".

## The result
- The labels are: «زائف» / "False", «معدّل» / "Altered", «مضلل» / "Misleading", «ينقصه سياق» / "Missing context", «صحيح» / "True", «ساخر» / "Satire". «معلومات غير كافية» / "Not enough information" means that no conclusion was reached and a person must decide.
- The AI's verdict is a draft. The final decision is always the fact-checker's.
- «المراجعة» / "Review" opens the full report with the evidence and the Reviewer's comments. The report can be downloaded as PDF or Markdown there and under the verdict.
- "${OUTPUT_NAMES.research.en}" ends with «البحث جاهز» / "Research ready": a summary and the sources. The person can add their own verdict with a reason and change it later.
- Sources show their credibility. «من المقتطف فقط» / "Snippet only" means the page itself could not be read.

## Image results
They are for the fact-checker only, are estimates that can be wrong, and never set the verdict.
- The two AI checks estimate whether a photo was made by AI. 2% means very few signs of AI in the photo; it does not mean that 2% of the photo is AI, and a low score does not prove that the photo is real.
- The edited-areas check marks in red the parts that may have been edited.
- OCR text can contain mistakes: compare it with the image.
- Geolocation gives up to 3 possible places with map links. A place from the photo's own GPS data comes first when there is one. An address can also be searched there.

## History, reports and deleting
- /history lists saved claims with a search box and filters (status, verdict, date, media type), and can be saved as PDF or CSV. Opening a claim shows its file.
- A finished AI check opens again from the history list on the /check page.
- Delete a claim with the bin button beside it in the history list on the /check page. It removes the claim with its sources, decisions, report and image, and can't be undone.
- /reports lists saved reports, which can be opened and downloaded.
- A check is saved as a private draft: its owner and the managers can read it, and only its owner can act on it. The app has no button yet for publishing a draft to the team.

## Trending topics (/trending-topics)
Topics that get attention in the news and in Google searches. Popularity is not evidence that something is true. Choose the period, country (type to search), language and source, then «تحديث الآن» / "Refresh now". The default source is news sites with Google's daily searches (past 24 hours); GDELT is the second choice, covers longer periods and is slower. Results are kept for 24 hours unless refreshed. Sudan shows news only.

## Managers
- /management: all claims and reports of the team, with search by text, person, verdict and date. This is where to see what a team member did.
- /team: only the list of members and their roles, not their checks. A manager can make someone a manager or a fact-checker.
- /blocked-sites: sites blocked for every claim; only managers can unblock them.
- /analytics: activity, verdicts and categories over time.

## Account
- /profile, "Settings" tab («الإعدادات»): name, interface language, password, sign out.
- A new account must be confirmed through the link sent by email. If it doesn't arrive, look in the spam folder or press «أرسل الرابط مجدداً» / "Send the link again".

## When something goes wrong
- "Invalid token" or "Unauthorized": usually the internet connection dropped. Refresh the page and try again; if it stays, sign out and in.
- A check that failed: press «ابدأ الفحص من جديد» / "Start again". If new checks don't start or stay in the queue, the fact-checking server may not be running: tell the person who runs it.
- An image is refused: use PNG, JPG or WebP under 5 MB.
- A tool gave no result: check that it was switched on before sending. Tools can't be added to a check that has started; start a new one.`;
