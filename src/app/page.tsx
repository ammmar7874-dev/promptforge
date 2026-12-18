"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SEED_PROMPTS, SEED_DATASETS, seedEvalHistory, diffLines } from "@/lib/forge";

const HERO_LINES = [
  "You write support replies for a Lahore courier company.",
  "Tone: warm and plain. No corporate filler.",
  "Apologise once. Give the tracking link.",
  "Customer: {{message}}  Order: {{order_id}}",
  "Reply in the customer's language.",
];
const IMG = {
  forge: "https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1100&q=70",
  type: "https://images.unsplash.com/photo-1562564055-71e051d33c19?auto=format&fit=crop&w=900&q=70",
  desk: "https://images.unsplash.com/photo-1499951360447-b19be8fe80f5?auto=format&fit=crop&w=900&q=70",
  bench: "https://images.unsplash.com/photo-1416879595882-3373a0480b5b?auto=format&fit=crop&w=900&q=70",
  press: "https://images.unsplash.com/photo-1568205612837-017257d2310a?auto=format&fit=crop&w=900&q=70",
};

export default function Landing() {
  const [typed, setTyped] = useState(0);
  const full = HERO_LINES.join("\n");
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setTyped(full.length); return; }
    let i = 0;
    const t = setInterval(() => { i += 2; setTyped(Math.min(i, full.length)); if (i >= full.length) clearInterval(t); }, 24);
    return () => clearInterval(t);
  }, [full]);
  useEffect(() => {
    const io = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting && e.target.classList.add("in")), { threshold: 0.1 });
    document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);
  const runs = useMemo(() => seedEvalHistory(), []);
  const board = useMemo(() => {
    const latest = new Map<string, (typeof runs)[number]>();
    runs.forEach((r) => latest.set(r.promptId, r));
    return [...latest.values()].sort((a, b) => b.passRate - a.passRate);
  }, [runs]);
  const support = SEED_PROMPTS[0];
  const diff = useMemo(() => diffLines(support.versions[2].body, support.versions[3].body), [support]);
  const shown = full.slice(0, typed);
  const totalCases = SEED_DATASETS.reduce((a, d) => a + d.cases.length, 0);
  const totalVersions = SEED_PROMPTS.reduce((a, p) => a + p.versions.length, 0);

  return (
    <div>
      <header className="topbar">
        <div className="topbar-in">
          <Link href="/" className="logo">
            <img src="/logo.png" alt="PromptForge anvil logo" width={44} height={44} />
            <span>Prompt<em>Forge</em></span>
          </Link>
          <nav className="navlinks">
            <a href="#scoreboard">Scoreboard</a>
            <a href="#proof">Proof sheet</a>
            <a href="#benches">Benches</a>
            <a href="#tiers">Tiers</a>
          </nav>
          <Link href="/login" className="btn small ember" style={{ marginLeft: "auto" }}>Open studio →</Link>
        </div>
      </header>

      <section className="poster-hero">
        <div className="poster-kicker">
          <span>Poster № 01 — Prompt engineering &amp; LLM evals</span>
          <span>Live free AI · no key · $0.00</span>
          <span>Lahore — est. 2026</span>
        </div>
        <h1 className="poster-words" aria-label="Prompt. Forge. Prove.">
          <span className="row"><span className="word">Prompt</span>
            <span className="hero-thumb halftone red-tint"><img src={IMG.press} alt="Printing press rollers" /></span>
          </span>
          <span className="row"><span className="word outline" style={{ animationDelay: ".12s" }}>Forge</span>
            <span className="word redword" style={{ animationDelay: ".24s" }}>&gt;_</span>
          </span>
          <span className="row"><span className="word" style={{ animationDelay: ".36s" }}>Prove</span>
            <span className="word redword" style={{ animationDelay: ".48s" }}>.</span>
          </span>
        </h1>
        <div className="ruler" />
        <div className="hero-grid">
          <div>
            <p className="hero-lede">
              Most teams keep their best prompt in a chat window and pray. PromptForge stamps every
              version, runs it against <b>real cases</b> on a <b>live free model</b>, and scores the
              actual output — so “v4 feels better” becomes a number you can defend.
            </p>
            <div className="hero-cta">
              <Link href="/login" className="btn ember">Run a free eval</Link>
              <a href="#scoreboard" className="btn ghost">See the scores ↓</a>
            </div>
            <p className="hero-note">Demo login prefilled · free engine, BYOK or labelled demo — never faked</p>
            <div className="hero-stats">
              <div><b>{SEED_PROMPTS.length}</b><span>Seeded prompts</span></div>
              <div><b>{totalVersions}</b><span>Stamped versions</span></div>
              <div><b>{totalCases}</b><span>Eval cases ready</span></div>
            </div>
          </div>
          <div className="forge-card" aria-label="A prompt being typed, version by version">
            <div className="fc-head">
              <span className="mono" style={{ fontSize: 12.5, fontWeight: 700 }}>&gt;_ support-courier-delay.prompt</span>
              <span className="stamp">v4 · active</span>
            </div>
            <pre>
              {shown.split(/(\{\{[\w.]+\}\})/g).map((part, i) =>
                part.startsWith("{{") ? <span key={i} className="var">{part}</span> : <span key={i}>{part}</span>
              )}
              <span className="cursor" />
            </pre>
            <div className="fc-stamps">
              {["v1 · too formal", "v2 · + tracking rule", "v3 · 90-word cap", "v4 · refund branch"].map((s, i) => (
                <span key={s} className="stamp" style={{ animationDelay: `${0.6 + i * 0.35}s` }}>{s}</span>
              ))}
            </div>
            <div className="fc-photo halftone"><img src={IMG.forge} alt="Blacksmith workshop bench with tools" loading="lazy" /></div>
          </div>
        </div>
      </section>

      <div className="ticker" aria-hidden="true">
        <div className="ticker-track">
          {[0, 1].map((k) => (
            <span key={k}>
              <span>Live free AI — no key</span><span>&gt;_</span>
              <span>Scores from actual outputs</span><span>&gt;_</span>
              <span>Every case labelled free / BYOK / demo</span><span>&gt;_</span>
              <span>Regressions flagged before deploy</span><span>&gt;_</span>
              <span>Roman Urdu is a first-class citizen</span><span>&gt;_</span>
            </span>
          ))}
        </div>
      </div>

      <div className="red-field">
        <section className="section" id="scoreboard">
          <p className="eyebrow reveal">Eval scoreboard — printed, not promised</p>
          <h2 className="reveal">Measured on the bench. <em>Not vibes.</em></h2>
          <p className="sub reveal">
            Latest scored run per prompt from the studio seed — coverage, similarity and hard-rule
            scorers over awkward real cases. Open the studio, pick the free engine, and re-run any
            row against a live model for $0.00.
          </p>
          <div className="scoreboard reveal">
            <div className="sb-row head">
              <span>Prompt</span><span className="sb-hide">Version</span><span>Pass</span>
              <span>Score</span><span>Avg latency</span>
            </div>
            {board.map((r) => {
              const p = SEED_PROMPTS.find((x) => x.id === r.promptId)!;
              return (
                <div className="sb-row" key={r.id}>
                  <span className="sb-name">{p.name}<small>{p.slug} · {r.results.length} cases · {r.at.slice(0, 10)}</small></span>
                  <span className="sb-hide"><span className="stamp">v{r.version}</span></span>
                  <span className="sb-pct">{Math.round(r.passRate * 100)}%</span>
                  <span className="sb-bar-wrap"><span className="sb-bar"><i style={{ width: `${Math.round(r.avgScore * 100)}%` }} /></span></span>
                  <span className="mono" style={{ fontWeight: 700 }}>{r.avgLatency} ms</span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      <section className="section" id="proof">
        <p className="eyebrow reveal">The proof sheet</p>
        <h2 className="reveal">Four lines changed. <em>Score moved.</em></h2>
        <p className="sub reveal">
          When the courier prompt learned to offer refunds for lost parcels, the diff was four lines —
          and the eval caught exactly which cases flipped. Diff, dataset and verdict live on one sheet.
        </p>
        <div className="proof-grid reveal">
          <div className="proof-col">
            <h3><span>support-courier-delay</span><span className="stamp">v3 · before</span></h3>
            {diff.filter((l) => l.type !== "add").map((l, i) => (
              <div key={i} className={`diff-line ${l.type === "del" ? "del" : ""}`}>
                <span className="sign">{l.type === "del" ? "−" : "·"}</span>{l.text || " "}
              </div>
            ))}
          </div>
          <div className="proof-col">
            <h3><span>support-courier-delay</span><span className="stamp green">v4 · shipped</span></h3>
            {diff.filter((l) => l.type !== "del").map((l, i) => (
              <div key={i} className={`diff-line ${l.type === "add" ? "add" : ""}`}>
                <span className="sign">{l.type === "add" ? "+" : "·"}</span>{l.text || " "}
              </div>
            ))}
          </div>
        </div>
        <div className="ruler" style={{ marginTop: 40 }} />
      </section>

      <section className="section" id="benches" style={{ paddingTop: 6 }}>
        <p className="eyebrow reveal">Three benches</p>
        <h2 className="reveal">One workshop. <em>Every tool real.</em></h2>
        <div className="benches">
          <article className="bench reveal">
            <div className="b-photo halftone"><img src={IMG.type} alt="Metal type in a typesetter tray" loading="lazy" /></div>
            <div className="b-body">
              <div className="num">01</div>
              <h3>Prompt library</h3>
              <p>Variables, tags, search, JSON import/export. Every edit strikes a new stamped version;
                rollback is one click and the LCS diff shows precisely what moved, line by line.</p>
            </div>
          </article>
          <article className="bench reveal">
            <div className="b-photo halftone red-tint"><img src={IMG.desk} alt="Working desk with laptop and notebooks" loading="lazy" /></div>
            <div className="b-body">
              <div className="num">02</div>
              <h3>Playground — live free</h3>
              <p>Default engine is a real keyless model (Pollinations, $0.00). BYOK for Groq, Gemini,
                OpenAI or Anthropic. Demo mode exists too — and is always labelled demo.</p>
            </div>
          </article>
          <article className="bench reveal">
            <div className="b-photo halftone"><img src={IMG.bench} alt="Hands working at a bench" loading="lazy" /></div>
            <div className="b-body">
              <div className="num">03</div>
              <h3>Datasets &amp; evals</h3>
              <p>CSV in, CSV out. Cases run sequentially on the free engine with throttling; each result
                carries its engine label, scorer verdicts, latency and honest cost.</p>
            </div>
          </article>
        </div>
      </section>

      <section className="section" id="tiers" style={{ paddingTop: 6 }}>
        <p className="eyebrow reveal">Poster tiers</p>
        <h2 className="reveal">Free bench first. <em>Pay only to scale.</em></h2>
        <p className="sub reveal">The demo is the full workshop — live free AI included, no card, no key.</p>
        <div className="tiers">
          <div className="tier reveal">
            <span className="tname">Apprentice</span>
            <div className="price">$0<small> / forever</small></div>
            <ul>
              <li>Live free AI engine, $0.00 runs</li>
              <li>Unlimited prompts &amp; versions</li>
              <li>Datasets, CSV import/export</li>
              <li>All scorers + head-to-head</li>
            </ul>
            <Link href="/login" className="btn ghost">Start free</Link>
          </div>
          <div className="tier hot reveal">
            <span className="tname">Journeyman · most benches</span>
            <div className="price">$12<small> / seat / month</small></div>
            <ul>
              <li>Bring your own provider keys</li>
              <li>Regression alerts on every run</li>
              <li>Trace explorer with feedback</li>
              <li>Engine-labelled audit trail</li>
            </ul>
            <Link href="/login" className="btn ember">Try the studio</Link>
          </div>
          <div className="tier reveal">
            <span className="tname">Master smith</span>
            <div className="price">$39<small> / seat / month</small></div>
            <ul>
              <li>PostgreSQL-backed workspaces</li>
              <li>FastAPI eval runner, self-hosted</li>
              <li>Team roles &amp; audit trail</li>
              <li>Humans on support</li>
            </ul>
            <Link href="/login" className="btn ghost">Talk to us</Link>
          </div>
        </div>
      </section>

      <footer className="footer">
        <div className="footer-in">
          <div>
            <div className="logo">
              <img src="/logo.png" alt="PromptForge anvil logo" width={44} height={44} />
              <span>Prompt<em>Forge</em></span>
            </div>
            <p style={{ marginTop: 18, maxWidth: "30em", color: "#d8cdb0" }}>
              Prompt engineering and LLM evaluation, printed like a poster and scored like steel.
              Original code, pattern-inspired by Langfuse (MIT).
            </p>
          </div>
          <div><h4>Benches</h4><Link href="/login">Prompt library</Link><Link href="/login">Playground</Link><Link href="/login">Eval runs</Link><Link href="/login">Traces</Link></div>
          <div><h4>Poster</h4><a href="#scoreboard">Scoreboard</a><a href="#proof">Proof sheet</a><a href="#tiers">Tiers</a></div>
          <div><h4>Demo</h4><Link href="/login">Sign in</Link><span className="mono" style={{ fontSize: 12.5 }}>demo@promptforge.app</span></div>
        </div>
        <div className="colophon">
          <span>Prompt / Forge / Prove — Lahore</span>
          <span>Cream · black ink · poster red</span>
        </div>
      </footer>
    </div>
  );
}
