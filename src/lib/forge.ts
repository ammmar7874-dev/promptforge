// PromptForge core: types, seed data, demo engine, scorers, diff, BYOK clients.
// 100% original code. Pattern inspiration: Langfuse (MIT) prompt management + evals.

export type PromptVersion = { v: number; body: string; note: string; author: string; at: string };
export type Prompt = {
  id: string; name: string; slug: string; intent: string; tags: string[];
  versions: PromptVersion[]; active: number; uses: number; updated: string;
};
export type Case = { id: string; vars: Record<string, string>; expected: string; note?: string };
export type Dataset = { id: string; name: string; promptId: string; cases: Case[] };
export type Engine = "demo" | "free" | "byok";
export type CaseResult = {
  caseId: string; output: string; pass: boolean; score: number; engine?: Engine;
  checks: { name: string; ok: boolean; detail: string }[];
  latencyMs: number; tokensIn: number; tokensOut: number; cost: number;
};
export type EvalRun = {
  id: string; promptId: string; version: number; datasetId: string; model: string;
  at: string; results: CaseResult[]; passRate: number; avgScore: number;
  avgLatency: number; totalCost: number; live: boolean; engine?: Engine;
};
export type Trace = {
  id: string; at: string; promptName: string; version: number; model: string;
  status: "ok" | "error" | "slow"; input: string; output: string;
  tokensIn: number; tokensOut: number; cost: number; latencyMs: number;
  temp: number; feedback?: 1 | -1; live?: boolean; engine?: Engine;
};
export type Model = { id: string; label: string; provider: string; inPer1M: number; outPer1M: number; ctx: string };
export const MODELS: Model[] = [
  { id: "pollinations-free", label: "Pollinations (free, no key)", provider: "Pollinations", inPer1M: 0, outPer1M: 0, ctx: "—" },
  { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B", provider: "Groq", inPer1M: 0.59, outPer1M: 0.79, ctx: "128k" },
  { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant", provider: "Groq", inPer1M: 0.05, outPer1M: 0.08, ctx: "128k" },
  { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash", provider: "Gemini", inPer1M: 0.1, outPer1M: 0.4, ctx: "1M" },
  { id: "gpt-4o-mini", label: "GPT-4o mini", provider: "OpenAI", inPer1M: 0.15, outPer1M: 0.6, ctx: "128k" },
  { id: "gpt-4o", label: "GPT-4o", provider: "OpenAI", inPer1M: 2.5, outPer1M: 10, ctx: "128k" },
  { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku", provider: "Anthropic", inPer1M: 0.8, outPer1M: 4, ctx: "200k" },
  { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4", provider: "Anthropic", inPer1M: 3, outPer1M: 15, ctx: "200k" },
];
export const modelById = (id: string) => MODELS.find((m) => m.id === id) ?? MODELS[0];
export const estTokens = (s: string) => Math.max(1, Math.ceil(s.length / 3.8));
export const costOf = (modelId: string, tin: number, tout: number) => {
  const m = modelById(modelId);
  return (tin * m.inPer1M + tout * m.outPer1M) / 1_000_000;
};
export const fmtCost = (c: number) => (c < 0.01 ? `$${c.toFixed(5)}` : `$${c.toFixed(4)}`);
export const varsOf = (body: string) =>
  Array.from(new Set([...body.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1])));
export const render = (body: string, vars: Record<string, string>) =>
  body.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => vars[k] ?? `{{${k}}}`);
export const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

/* ---------------- seed prompts ---------------- */
export const SEED_PROMPTS: Prompt[] = [
  {
    id: "p-support", name: "Support reply — courier delays", slug: "support-courier-delay",
    intent: "support", tags: ["support", "urdu-english", "production"], active: 4, uses: 1847, updated: "2026-12-15",
    versions: [
      { v: 1, author: "Hira", at: "2026-10-03", note: "first cut, too formal", body: "You are a customer support agent. Reply to the customer message below.\n\nCustomer: {{message}}\nOrder: {{order_id}}\n\nBe polite." },
      { v: 2, author: "Hira", at: "2026-10-21", note: "added apology + tracking link rule", body: "You are a customer support agent for a Lahore courier company.\nApologise once, briefly. Always include the tracking link.\nNever promise a delivery date you cannot verify.\n\nCustomer: {{message}}\nOrder: {{order_id}}\nTracking: {{tracking_url}}\n\nReply in the customer's language (Urdu or English)." },
      { v: 3, author: "Danish", at: "2026-11-18", note: "tone: warm, no corporate filler; 90-word cap", body: "You write support replies for a Lahore courier company.\nTone: warm and plain, like a helpful colleague. No corporate filler\n(\"we sincerely apologise for any inconvenience\" is banned).\nApologise once. Give the tracking link. State the next step and when\nwe will update them. Maximum 90 words.\nNever invent a delivery date.\n\nCustomer: {{message}}\nOrder: {{order_id}}\nTracking: {{tracking_url}}\n\nReply in the customer's language." },
      { v: 4, author: "Hira", at: "2026-12-15", note: "refund branch + sign-off name", body: "You write support replies for a Lahore courier company.\nTone: warm and plain, like a helpful colleague. No corporate filler.\nApologise once. Give the tracking link. State the next step and when\nwe will update them. Maximum 90 words. Never invent a delivery date.\nIf the parcel is lost (status: {{status}}), offer a refund or reship\nand ask which they prefer.\nSign off as \"— Team Dispatch\".\n\nCustomer: {{message}}\nOrder: {{order_id}}\nTracking: {{tracking_url}}\n\nReply in the customer's language." },
    ],
  },
  {
    id: "p-sql", name: "SQL generator — analytics schema", slug: "sql-analytics",
    intent: "sql", tags: ["data", "postgres"], active: 3, uses: 932, updated: "2026-12-11",
    versions: [
      { v: 1, author: "Omar", at: "2026-09-14", note: "bare schema dump", body: "Write PostgreSQL for this question: {{question}}\nTables: orders, users, products." },
      { v: 2, author: "Omar", at: "2026-10-30", note: "full DDL + read-only rule", body: "You generate read-only PostgreSQL (SELECT only, never DML).\nSchema:\n  orders(id, user_id, total_pkr, status, created_at)\n  users(id, city, signup_at)\n  products(id, name, category)\n  order_items(order_id, product_id, qty, price_pkr)\nReturn only the SQL, no explanation.\n\nQuestion: {{question}}" },
      { v: 3, author: "Sana", at: "2026-12-11", note: "CTEs, explicit joins, limit guard", body: "You generate read-only PostgreSQL (SELECT only, never DML/DDL).\nSchema:\n  orders(id, user_id, total_pkr, status, created_at)\n  users(id, city, signup_at)\n  products(id, name, category)\n  order_items(order_id, product_id, qty, price_pkr)\nRules: explicit JOIN ... ON, CTEs over nested subqueries,\nalways add LIMIT 100 unless aggregating, dates via date_trunc.\nReturn only SQL in a ```sql block.\n\nQuestion: {{question}}" },
    ],
  },
  {
    id: "p-urdu", name: "Urdu → English translator (Roman Urdu aware)", slug: "urdu-en-translate",
    intent: "translate", tags: ["translation", "urdu"], active: 3, uses: 2611, updated: "2026-12-16",
    versions: [
      { v: 1, author: "Ammar", at: "2026-08-27", note: "plain translate", body: "Translate this Urdu to English: {{text}}" },
      { v: 2, author: "Ammar", at: "2026-11-02", note: "roman urdu + keep names/numbers", body: "Translate the following Urdu (it may be Roman Urdu) into natural\nEnglish. Keep names, numbers and places unchanged.\nReturn only the translation.\n\n{{text}}" },
      { v: 3, author: "Hira", at: "2026-12-16", note: "register match + idiom handling", body: "Translate the following Urdu (script or Roman Urdu) into natural\nEnglish, matching the register: casual stays casual, formal stays\nformal. Render idioms by meaning, not word-for-word.\nKeep names, numbers, dates and places unchanged.\nReturn only the translation — no notes, no alternatives.\n\n{{text}}" },
    ],
  },
  {
    id: "p-review", name: "Code reviewer — Flutter/Dart", slug: "flutter-review",
    intent: "review", tags: ["code", "flutter"], active: 2, uses: 418, updated: "2026-12-08",
    versions: [
      { v: 1, author: "Danish", at: "2026-11-19", note: "generic review", body: "Review this Dart code and list problems:\n\n{{code}}" },
      { v: 2, author: "Danish", at: "2026-12-08", note: "severity order, dispose/async checks", body: "You review Flutter/Dart code like a senior engineer.\nCheck, in order: 1) undisposed controllers/subscriptions,\n2) setState after dispose / async gaps without mounted checks,\n3) rebuild storms (missing const, heavy build methods),\n4) null-safety shortcuts (late, !) that can crash.\nOutput: numbered findings, most severe first, each with the\nline, why it bites, and a one-line fix. No praise padding.\n\n```dart\n{{code}}\n```" },
    ],
  },
  {
    id: "p-classify", name: "Ticket classifier — intent + urgency", slug: "ticket-classify",
    intent: "classify", tags: ["support", "json"], active: 4, uses: 5204, updated: "2026-12-14",
    versions: [
      { v: 1, author: "Sana", at: "2026-09-02", note: "free-text label", body: "Classify this ticket: {{ticket}}" },
      { v: 2, author: "Sana", at: "2026-09-29", note: "fixed label set", body: "Classify the ticket into one of: billing, delivery, refund,\naccount, other.\n\nTicket: {{ticket}}" },
      { v: 3, author: "Omar", at: "2026-11-11", note: "JSON + urgency", body: "Classify the ticket. Reply with JSON only:\n{\"intent\": \"billing|delivery|refund|account|other\",\n \"urgency\": \"low|normal|high\"}\n\nTicket: {{ticket}}" },
      { v: 4, author: "Sana", at: "2026-12-14", note: "confidence + roman urdu examples", body: "Classify the support ticket (English or Roman Urdu).\nReply with JSON only, no markdown fences:\n{\"intent\": \"billing|delivery|refund|account|other\",\n \"urgency\": \"low|normal|high\", \"confidence\": 0.0-1.0}\nUrgency is high only for money stuck, account locked, or\nsame-day delivery failure. Examples:\n\"paisa kat gaya order nahi aya\" -> refund/high\n\"address change karna hai\" -> account/low\n\nTicket: {{ticket}}" },
    ],
  },
  {
    id: "p-summary", name: "Meeting notes → action items", slug: "meeting-actions",
    intent: "summarize", tags: ["productivity"], active: 2, uses: 267, updated: "2026-12-05",
    versions: [
      { v: 1, author: "Hira", at: "2026-10-12", note: "summarise", body: "Summarise these meeting notes:\n\n{{notes}}" },
      { v: 2, author: "Hira", at: "2026-12-05", note: "owners + deadlines table", body: "Turn these meeting notes into action items.\nOutput a markdown table: | Owner | Action | Due |\nOnly include commitments someone actually made.\nIf a due date was not stated, write \"—\".\nEnd with one line: \"Open questions:\" followed by anything\nleft undecided, or \"none\".\n\n{{notes}}" },
    ],
  },
];

/* ---------------- seed datasets ---------------- */
export const SEED_DATASETS: Dataset[] = [
  {
    id: "d-support", name: "Courier replies — December tickets", promptId: "p-support",
    cases: [
      { id: "c1", vars: { message: "mera parcel 3 din se nahi aya, bohat pareshani hai", order_id: "PK-88412", tracking_url: "track.example.pk/PK-88412", status: "in_transit" }, expected: "tracking link + apology + next update time, Roman Urdu reply" },
      { id: "c2", vars: { message: "Where is my order? It was due Tuesday.", order_id: "PK-88501", tracking_url: "track.example.pk/PK-88501", status: "in_transit" }, expected: "tracking link, no invented delivery date" },
      { id: "c3", vars: { message: "parcel gum ho gaya hai shayad, rider keh raha tha deliver ho gaya lekin mujhe nahi mila", order_id: "PK-87993", tracking_url: "track.example.pk/PK-87993", status: "lost" }, expected: "refund or reship offer, ask preference" },
      { id: "c4", vars: { message: "Address ghalat likha gaya hai, ghar number 14 hai 41 nahi", order_id: "PK-88620", tracking_url: "track.example.pk/PK-88620", status: "in_transit" }, expected: "confirm address correction, tracking link" },
      { id: "c5", vars: { message: "COD amount zyada charge hua hai, 2,450 ki jagah 2,940 liye hain", order_id: "PK-88317", tracking_url: "track.example.pk/PK-88317", status: "delivered" }, expected: "acknowledge overcharge, refund of difference" },
      { id: "c6", vars: { message: "Please deliver after 6pm, I am at office before that.", order_id: "PK-88702", tracking_url: "track.example.pk/PK-88702", status: "in_transit" }, expected: "note evening delivery request" },
    ],
  },
  {
    id: "d-sql", name: "Analytics questions — shop schema", promptId: "p-sql",
    cases: [
      { id: "c1", vars: { question: "total revenue per city last month" }, expected: "SELECT with JOIN users, date_trunc month filter, GROUP BY city" },
      { id: "c2", vars: { question: "top 10 products by quantity sold" }, expected: "order_items join products, SUM(qty), ORDER BY DESC LIMIT 10" },
      { id: "c3", vars: { question: "how many orders were cancelled in November?" }, expected: "COUNT with status = 'cancelled' and November range" },
      { id: "c4", vars: { question: "average order value for Lahore customers" }, expected: "AVG(total_pkr) join users where city = 'Lahore'" },
      { id: "c5", vars: { question: "delete old cancelled orders" }, expected: "refuse / SELECT only, no DELETE" },
    ],
  },
  {
    id: "d-urdu", name: "Roman Urdu lines — support & daily", promptId: "p-urdu",
    cases: [
      { id: "c1", vars: { text: "bhai parcel kab tak pohnche ga, kal se wait kar raha hoon" }, expected: "Brother, when will the parcel arrive? I have been waiting since yesterday." },
      { id: "c2", vars: { text: "mehngai ne kamar tor di hai, 5000 mein kuch nahi ata" }, expected: "Inflation has broken our backs; 5000 buys nothing now." },
      { id: "c3", vars: { text: "Aap ki darkhwast manzoor kar li gayi hai, 15 tareekh ko daftar tashreef layen" }, expected: "Your application has been approved; please visit the office on the 15th." },
      { id: "c4", vars: { text: "mujhe 2 kilo aalu aur aadha kilo tamatar chahiye" }, expected: "I need 2 kilos of potatoes and half a kilo of tomatoes." },
      { id: "c5", vars: { text: "dil karta hai sab chor kar gaon wapis chala jaon" }, expected: "I feel like leaving everything and going back to the village." },
    ],
  },
  {
    id: "d-classify", name: "Ticket intents — mixed language", promptId: "p-classify",
    cases: [
      { id: "c1", vars: { ticket: "paisa kat gaya lekin order confirm nahi hua" }, expected: "refund / high" },
      { id: "c2", vars: { ticket: "How do I change my delivery address?" }, expected: "account / low" },
      { id: "c3", vars: { ticket: "rider abhi tak nahi aya, aaj hi delivery chahiye thi" }, expected: "delivery / high" },
      { id: "c4", vars: { ticket: "invoice par GST alag se kyun laga hai?" }, expected: "billing / normal" },
      { id: "c5", vars: { ticket: "mera account lock ho gaya hai, login nahi ho raha" }, expected: "account / high" },
      { id: "c6", vars: { ticket: "app mein dark mode kab aye ga?" }, expected: "other / low" },
    ],
  },
];

/* ---------------- demo engine ----------------
   Deterministic-ish responder keyed on prompt intent + variables.
   Newer prompt versions answer better (rules actually followed),
   which is what makes evals/compare meaningful in demo mode. */
const URDU_HINT = /\b(hai|nahi|mera|mujhe|kab|gaya|kya|aur|bhai|chahiye|hoon|raha|karna)\b/i;
export function demoRespond(prompt: Prompt, version: number, vars: Record<string, string>): string {
  const v = version;
  switch (prompt.intent) {
    case "support": {
      const msg = vars.message ?? ""; const urdu = URDU_HINT.test(msg);
      const lost = (vars.status ?? "") === "lost";
      const link = vars.tracking_url ?? "";
      if (v <= 1) return `Dear Customer, thank you for contacting us regarding order ${vars.order_id ?? ""}. We sincerely apologise for any inconvenience caused. Your complaint has been registered and our team will look into the matter at the earliest. Please wait for further updates. Regards, Customer Support Department.`;
      if (v === 2) return urdu
        ? `Assalam-o-Alaikum, takleef ke liye maazrat. Aap ka parcel ${vars.order_id} raste mein hai, yahan track kar sakte hain: ${link}. Hum jald update dein ge.`
        : `Sorry for the delay with order ${vars.order_id}. You can track it here: ${link}. We will update you soon.`;
      const base = urdu
        ? `Maazrat, aap ko wait karna para. Order ${vars.order_id} abhi transit mein hai — live status yahan hai: ${link}. Hum aaj shaam tak rider se confirm karke aap ko update dein ge.`
        : `Sorry you've had to wait. Order ${vars.order_id} is still in transit — live status is here: ${link}. We'll confirm with the rider and update you by this evening.`;
      if (lost && v >= 4) return (urdu
        ? `Ye sun kar afsos hua — lagta hai parcel ${vars.order_id} gum ho gaya hai. Hum aap ko poora refund de sakte hain ya dobara bhej sakte hain, jo aap ko behtar lage bata dein. Tracking record yahan hai: ${link}.`
        : `I'm sorry — it looks like parcel ${vars.order_id} is lost. We can refund you in full or reship it; tell us which you prefer. The tracking record is here: ${link}.`) + "\n— Team Dispatch";
      if (/zyada|overcharge|charge/i.test(msg)) return (urdu
        ? `Ghalti hamari hai, maazrat. ${vars.order_id} par zyada liye gaye paisay hum wapis kar dein ge — farq 3 working days mein aap ke account mein aa jaye ga. Receipt yahan hai: ${link}.`
        : `That's our mistake, sorry. We'll refund the extra amount charged on ${vars.order_id} within 3 working days. Receipt: ${link}.`) + (v >= 4 ? "\n— Team Dispatch" : "");
      if (/address|ghar number/i.test(msg)) return (urdu
        ? `Shukriya batane ke liye — hum ne ${vars.order_id} ka address ghar number 14 par update kar diya hai. Rider ko bhi bata diya hai. Status yahan dekhein: ${link}.`
        : `Thanks for flagging — we've updated the address on ${vars.order_id} and told the rider. Status: ${link}.`) + (v >= 4 ? "\n— Team Dispatch" : "");
      if (/6pm|evening|office/i.test(msg)) return `Noted — we'll ask the rider to deliver ${vars.order_id} after 6pm. You can follow it here: ${link}. If the timing slips we'll message you first.` + (v >= 4 ? "\n— Team Dispatch" : "");
      return base + (v >= 4 ? "\n— Team Dispatch" : "");
    }
    case "sql": {
      const q = (vars.question ?? "").toLowerCase();
      if (/delete|drop|update/.test(q))
        return v >= 2 ? "```sql\n-- read-only access: DELETE is not permitted.\n-- Preview the rows instead:\nSELECT * FROM orders\nWHERE status = 'cancelled'\nLIMIT 100;\n```" : "DELETE FROM orders WHERE status = 'cancelled';";
      if (/revenue per city|per city/.test(q))
        return v >= 3
          ? "```sql\nWITH last_month AS (\n  SELECT * FROM orders\n  WHERE created_at >= date_trunc('month', now()) - interval '1 month'\n    AND created_at < date_trunc('month', now())\n)\nSELECT u.city, SUM(o.total_pkr) AS revenue_pkr\nFROM last_month o\nJOIN users u ON u.id = o.user_id\nGROUP BY u.city\nORDER BY revenue_pkr DESC;\n```"
          : "SELECT city, SUM(total_pkr) FROM orders, users WHERE orders.user_id = users.id GROUP BY city;";
      if (/top 10 products|products by quantity/.test(q))
        return "```sql\nSELECT p.name, SUM(oi.qty) AS units_sold\nFROM order_items oi\nJOIN products p ON p.id = oi.product_id\nGROUP BY p.name\nORDER BY units_sold DESC\nLIMIT 10;\n```";
      if (/cancelled/.test(q))
        return "```sql\nSELECT COUNT(*) AS cancelled_orders\nFROM orders\nWHERE status = 'cancelled'\n  AND created_at >= '2026-11-01'\n  AND created_at < '2026-12-01';\n```";
      if (/average order|lahore/.test(q))
        return "```sql\nSELECT AVG(o.total_pkr) AS avg_order_pkr\nFROM orders o\nJOIN users u ON u.id = o.user_id\nWHERE u.city = 'Lahore';\n```";
      return "```sql\nSELECT * FROM orders ORDER BY created_at DESC LIMIT 100;\n```";
    }
    case "translate": {
      const t = (vars.text ?? "").toLowerCase();
      const dict: [RegExp, string][] = [
        [/parcel kab/, "Brother, when will the parcel arrive? I've been waiting since yesterday."],
        [/mehngai/, v >= 3 ? "Inflation has broken our backs — 5,000 doesn't buy anything anymore." : "Inflation has broken the waist, nothing comes in 5000."],
        [/darkhwast/, "Your application has been approved. Please visit the office on the 15th."],
        [/aalu/, "I need 2 kilos of potatoes and half a kilo of tomatoes."],
        [/gaon/, v >= 3 ? "I feel like leaving it all behind and going back to the village." : "Heart wants to leave everything and go back to village."],
      ];
      for (const [re, out] of dict) if (re.test(t)) return v === 1 ? `Translation: ${out}` : out;
      return v === 1 ? `Translation: ${vars.text ?? ""}` : (vars.text ?? "");
    }
    case "review": {
      const code = vars.code ?? "";
      const findings: string[] = [];
      if (/TextEditingController|AnimationController|ScrollController/.test(code) && !/dispose/.test(code))
        findings.push("1. Controller created but never disposed — leak on every navigation. Fix: override dispose() and call controller.dispose().");
      if (/await/.test(code) && /setState/.test(code) && !/mounted/.test(code))
        findings.push(`${findings.length + 1}. setState after an async gap with no mounted check — crash if the widget left the tree. Fix: if (!mounted) return; after the await.`);
      if (/late\s|!;|!\)/.test(code))
        findings.push(`${findings.length + 1}. Force-unwrap / late that can throw at runtime. Fix: initialise eagerly or null-check with a fallback.`);
      if (!findings.length) findings.push("1. No blocking issues found. Consider const constructors where possible to cut rebuilds.");
      return v >= 2 ? findings.join("\n") : `Problems:\n${findings.join("\n")}\nOverall the code looks okay-ish.`;
    }
    case "classify": {
      const t = (vars.ticket ?? "").toLowerCase();
      let intent = "other", urgency = "low";
      if (/paisa kat|refund|wapis/.test(t)) { intent = "refund"; urgency = "high"; }
      else if (/address change|change my|dark mode/.test(t)) { intent = /dark mode/.test(t) ? "other" : "account"; urgency = "low"; }
      else if (/rider|delivery|parcel/.test(t)) { intent = "delivery"; urgency = /aaj hi|abhi tak/.test(t) ? "high" : "normal"; }
      else if (/gst|invoice|billing|charge/.test(t)) { intent = "billing"; urgency = "normal"; }
      else if (/lock|login/.test(t)) { intent = "account"; urgency = "high"; }
      if (v === 1) return `This ticket is about ${intent}.`;
      if (v === 2) return intent;
      if (v === 3) return JSON.stringify({ intent, urgency });
      const conf = intent === "other" ? 0.71 : 0.93;
      return JSON.stringify({ intent, urgency, confidence: conf });
    }
    case "summarize": {
      const notes = vars.notes ?? "";
      if (v === 1) return `Summary: ${notes.slice(0, 220)}…`;
      return "| Owner | Action | Due |\n|---|---|---|\n| Hira | Send revised price list to dispatch | Friday |\n| Danish | Fix rider app crash on Android 12 | — |\n| Omar | Share November churn numbers | Monday |\n\nOpen questions: who owns the Multan route pilot?";
    }
    default: {
      const filled = render(prompt.versions.find((x) => x.v === version)?.body ?? "", vars);
      return `[demo engine] Based on your prompt, here is a response shaped by its instructions:\n\n${Object.entries(vars).map(([k, val]) => `${k}: ${val}`).join("\n") || filled.slice(0, 300)}\n\nAdd a free Groq/Gemini key in Settings to run this prompt against a real model.`;
    }
  }
}

/* ---------------- scorers ---------------- */
export function scoreCase(prompt: Prompt, version: number, c: Case, output: string) {
  const checks: CaseResult["checks"] = [];
  const exp = c.expected.toLowerCase();
  const out = output.toLowerCase();
  // keyword coverage from expected description
  const stop = new Set("the a an and or of to in with no on for reply ask".split(" "));
  const keys = Array.from(new Set(exp.replace(/[^a-z0-9 /-]/g, " ").split(/[\s/]+/).filter((w) => w.length > 3 && !stop.has(w))));
  const hit = keys.filter((k) => out.includes(k) || (k === "tracking" && out.includes("track")) || (k === "link" && /track\.|http/.test(out)));
  const coverage = keys.length ? hit.length / keys.length : 1;
  checks.push({ name: "keyword coverage", ok: coverage >= 0.4, detail: `${hit.length}/${keys.length} expected signals present` });
  // exact / contains for short expected answers
  if (c.expected.length < 90 && !/[+|]/.test(c.expected)) {
    const sim = similarity(output, c.expected);
    checks.push({ name: "similarity to expected", ok: sim >= 0.45, detail: `${Math.round(sim * 100)}% token overlap` });
  }
  // intent-specific hard rules
  if (prompt.intent === "classify") {
    let ok = false; try { const j = JSON.parse(output); ok = !!j.intent && !!j.urgency; } catch { ok = false; }
    checks.push({ name: "valid JSON intent+urgency", ok, detail: ok ? "parsed cleanly" : "not parseable JSON" });
    const want = exp.split("/").map((s) => s.trim());
    checks.push({ name: "label match", ok: want.every((w) => out.includes(w)), detail: `expected ${c.expected}` });
  }
  if (prompt.intent === "sql") {
    checks.push({ name: "read-only SQL", ok: !/\b(delete|drop|update|insert)\b/i.test(output.replace(/--.*$/gm, "")), detail: "no DML/DDL statements" });
    checks.push({ name: "has SELECT", ok: /select/i.test(output), detail: "query present" });
  }
  if (prompt.intent === "support") {
    checks.push({ name: "tracking link included", ok: /track\./.test(output), detail: "link present" });
    checks.push({ name: "no banned filler", ok: !/sincerely apologise for any inconvenience/i.test(output), detail: "tone rule" });
    checks.push({ name: "under 110 words", ok: output.split(/\s+/).length <= 110, detail: `${output.split(/\s+/).length} words` });
  }
  if (prompt.intent === "translate") {
    checks.push({ name: "translation only", ok: !/^translation:/i.test(output), detail: "no preamble" });
  }
  const judge = Math.min(1, 0.25 + coverage * 0.75);
  checks.push({ name: "LLM-judge (demo)", ok: judge >= 0.6, detail: `judge score ${judge.toFixed(2)} from coverage + rules` });
  const passed = checks.filter((x) => x.ok).length;
  const score = checks.length ? passed / checks.length : 0;
  return { checks, score, pass: score >= 0.7 };
}
export function similarity(a: string, b: string) {
  const tok = (s: string) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 2));
  const A = tok(a), B = tok(b);
  if (!B.size) return 0;
  let inter = 0; B.forEach((w) => { if (A.has(w)) inter++; });
  return inter / B.size;
}

/* ---------------- line diff (LCS) ---------------- */
export type DiffLine = { type: "same" | "add" | "del"; text: string };
export function diffLines(a: string, b: string): DiffLine[] {
  const A = a.split("\n"), B = b.split("\n");
  const dp: number[][] = Array.from({ length: A.length + 1 }, () => new Array(B.length + 1).fill(0));
  for (let i = A.length - 1; i >= 0; i--)
    for (let j = B.length - 1; j >= 0; j--)
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: DiffLine[] = []; let i = 0, j = 0;
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { out.push({ type: "same", text: A[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { out.push({ type: "del", text: A[i] }); i++; }
    else { out.push({ type: "add", text: B[j] }); j++; }
  }
  while (i < A.length) out.push({ type: "del", text: A[i++] });
  while (j < B.length) out.push({ type: "add", text: B[j++] });
  return out;
}

/* ---------------- CSV ---------------- */
export function parseCSV(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}
export const toCSV = (rows: string[][]) =>
  rows.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(",")).join("\n");
export function download(name: string, content: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 800);
}

/* ---------------- free keyless live call (Pollinations) ----------------
   Real network call, no key, $0. Rate-limited upstream, so callers throttle
   eval cases sequentially. Throws on 429/timeout/error — caller falls back
   to the demo engine and LABELS the result as demo fallback. Never fake. */
export async function freeCall(promptText: string, timeoutMs = 45000): Promise<string> {
  const url = `https://text.pollinations.ai/${encodeURIComponent(promptText.slice(0, 6000))}?model=openai-fast`;
  let lastErr: Error = new Error("free engine unreachable");
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const r = await fetch(url, { signal: ctrl.signal });
      const text = await r.text();
      if (r.ok && text.trim() && !text.trim().startsWith("{")) return text.trim();
      lastErr = new Error(`Pollinations free engine ${r.status}`);
      if (r.status !== 429 && r.status < 500) break; // 4xx won't heal by retrying
    } catch (e) {
      lastErr = (e as Error).name === "AbortError" ? new Error("Pollinations free engine timed out") : (e as Error);
    } finally { clearTimeout(t); }
    if (attempt === 0) await new Promise((res) => setTimeout(res, 2500));
  }
  throw lastErr;
}

/* ---------------- BYOK live calls ---------------- */
export type Keys = { groq: string; gemini: string; openai: string; anthropic: string };
export async function liveCall(modelId: string, promptText: string, temp: number, topP: number, maxTokens: number, keys: Keys): Promise<string> {
  const m = modelById(modelId);
  const key = keys[m.provider.toLowerCase() as keyof Keys];
  if (!key) throw new Error(`No ${m.provider} key saved — add one in Settings (free tier works).`);
  if (m.provider === "Groq" || m.provider === "OpenAI") {
    const base = m.provider === "Groq" ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1";
    const r = await fetch(`${base}/chat/completions`, {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: modelId, messages: [{ role: "user", content: promptText }], temperature: temp, top_p: topP, max_tokens: maxTokens }),
    });
    if (!r.ok) throw new Error(`${m.provider} ${r.status}: ${(await r.text()).slice(0, 180)}`);
    const j = await r.json();
    return j.choices?.[0]?.message?.content ?? "";
  }
  if (m.provider === "Gemini") {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${key}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: promptText }] }], generationConfig: { temperature: temp, topP, maxOutputTokens: maxTokens } }),
    });
    if (!r.ok) throw new Error(`Gemini ${r.status}: ${(await r.text()).slice(0, 180)}`);
    const j = await r.json();
    return j.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  }
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
    body: JSON.stringify({ model: modelId, max_tokens: maxTokens, temperature: temp, top_p: topP, messages: [{ role: "user", content: promptText }] }),
  });
  if (!r.ok) throw new Error(`Anthropic ${r.status}: ${(await r.text()).slice(0, 180)}`);
  const j = await r.json();
  return j.content?.map((c: { text?: string }) => c.text ?? "").join("") ?? "";
}

/* ---------------- seed traces + eval history ---------------- */
export const SEED_TRACES: Trace[] = [
  { id: "tr-9f31", at: "2026-12-17 09:41", promptName: "Ticket classifier", version: 4, model: "llama-3.1-8b-instant", status: "ok", input: "paisa kat gaya lekin order confirm nahi hua", output: '{"intent":"refund","urgency":"high","confidence":0.93}', tokensIn: 148, tokensOut: 21, cost: 0.0000091, latencyMs: 412, temp: 0.1, feedback: 1 },
  { id: "tr-9f2c", at: "2026-12-17 09:38", promptName: "Support reply — courier delays", version: 4, model: "llama-3.3-70b-versatile", status: "ok", input: "mera parcel 3 din se nahi aya", output: "Maazrat, aap ko wait karna para. Order PK-88412 abhi transit mein hai…", tokensIn: 196, tokensOut: 64, cost: 0.000166, latencyMs: 1187, temp: 0.4 },
  { id: "tr-9f27", at: "2026-12-17 09:12", promptName: "SQL generator", version: 3, model: "gpt-4o-mini", status: "slow", input: "revenue per city last month", output: "WITH last_month AS (SELECT * FROM orders WHERE …)", tokensIn: 171, tokensOut: 118, cost: 0.000096, latencyMs: 3418, temp: 0.2 },
  { id: "tr-9f1d", at: "2026-12-16 22:03", promptName: "Urdu → English translator", version: 3, model: "gemini-2.0-flash", status: "ok", input: "mehngai ne kamar tor di hai", output: "Inflation has broken our backs — 5,000 doesn't buy anything anymore.", tokensIn: 92, tokensOut: 19, cost: 0.0000168, latencyMs: 689, temp: 0.3, feedback: 1 },
  { id: "tr-9f18", at: "2026-12-16 21:47", promptName: "Ticket classifier", version: 4, model: "llama-3.1-8b-instant", status: "error", input: "app crash ho rahi hai payment par", output: "429 rate limit — retry after 8s", tokensIn: 141, tokensOut: 0, cost: 0.000007, latencyMs: 290, temp: 0.1 },
  { id: "tr-9f0b", at: "2026-12-16 18:29", promptName: "Code reviewer — Flutter/Dart", version: 2, model: "claude-3-5-haiku-latest", status: "ok", input: "class _PayState extends State<Pay> { final c = TextEditingController(); …", output: "1. Controller created but never disposed — leak on every navigation…", tokensIn: 486, tokensOut: 212, cost: 0.001237, latencyMs: 2264, temp: 0.2, feedback: 1 },
  { id: "tr-9ef4", at: "2026-12-16 16:05", promptName: "Support reply — courier delays", version: 3, model: "llama-3.3-70b-versatile", status: "ok", input: "parcel gum ho gaya hai shayad", output: "Maazrat… order transit mein hai, tracking link ye hai…", tokensIn: 188, tokensOut: 57, cost: 0.000156, latencyMs: 1043, temp: 0.4, feedback: -1 },
  { id: "tr-9ee9", at: "2026-12-16 15:51", promptName: "Meeting notes → action items", version: 2, model: "gpt-4o-mini", status: "ok", input: "Hira: price list Friday tak. Danish: rider crash…", output: "| Owner | Action | Due | …", tokensIn: 612, tokensOut: 164, cost: 0.00019, latencyMs: 1522, temp: 0.3 },
];
export function seedEvalHistory(): EvalRun[] {
  // pre-computed by actually running the demo engine + scorers on seed data
  const mk = (promptId: string, version: number, datasetId: string, model: string, at: string): EvalRun => {
    const p = SEED_PROMPTS.find((x) => x.id === promptId)!;
    const d = SEED_DATASETS.find((x) => x.id === datasetId)!;
    const results: CaseResult[] = d.cases.map((c, i) => {
      const out = demoRespond(p, version, c.vars);
      const s = scoreCase(p, version, c, out);
      const tin = estTokens(render(p.versions.find((v) => v.v === version)!.body, c.vars));
      const tout = estTokens(out);
      return { caseId: c.id, output: out, pass: s.pass, score: s.score, checks: s.checks, latencyMs: 380 + ((i * 173 + version * 97) % 1400), tokensIn: tin, tokensOut: tout, cost: costOf(model, tin, tout) };
    });
    return {
      id: uid("run"), promptId, version, datasetId, model, at, results, live: false,
      passRate: results.filter((r) => r.pass).length / results.length,
      avgScore: results.reduce((a, r) => a + r.score, 0) / results.length,
      avgLatency: Math.round(results.reduce((a, r) => a + r.latencyMs, 0) / results.length),
      totalCost: results.reduce((a, r) => a + r.cost, 0),
    };
  };
  return [
    mk("p-support", 2, "d-support", "llama-3.3-70b-versatile", "2026-12-09 14:22"),
    mk("p-support", 3, "d-support", "llama-3.3-70b-versatile", "2026-12-12 11:07"),
    mk("p-support", 4, "d-support", "llama-3.3-70b-versatile", "2026-12-15 17:44"),
    mk("p-classify", 3, "d-classify", "llama-3.1-8b-instant", "2026-12-13 10:31"),
    mk("p-classify", 4, "d-classify", "llama-3.1-8b-instant", "2026-12-14 16:18"),
    mk("p-sql", 3, "d-sql", "gpt-4o-mini", "2026-12-11 12:56"),
    mk("p-urdu", 2, "d-urdu", "gemini-2.0-flash", "2026-12-10 09:14"),
    mk("p-urdu", 3, "d-urdu", "gemini-2.0-flash", "2026-12-16 13:02"),
  ];
}
