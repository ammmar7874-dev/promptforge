"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Prompt, Dataset, EvalRun, Trace, Case, Keys, MODELS, modelById, SEED_PROMPTS, SEED_DATASETS,
  SEED_TRACES, seedEvalHistory, varsOf, render, estTokens, costOf, fmtCost, demoRespond, scoreCase,
  diffLines, parseCSV, toCSV, download, liveCall, freeCall, uid, Engine,
} from "@/lib/forge";

type Section = "dashboard" | "prompts" | "prompt" | "playground" | "datasets" | "evals" | "traces" | "settings";
type Toast = { id: string; msg: string; undo?: () => void };
const LS = "pf-state-v2";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Gauge({ value, label }: { value: number; label: string }) {
  const deg = -90 + Math.min(1, Math.max(0, value)) * 180;
  return (
    <div style={{ textAlign: "center" }}>
      <svg className="gauge" viewBox="0 0 128 128" role="img" aria-label={`${label}: ${Math.round(value * 100)} percent`}>
        <circle cx="64" cy="64" r="58" fill="var(--paper)" stroke="var(--ink)" strokeWidth="3" />
        <circle cx="64" cy="64" r="49" fill="none" stroke="var(--line2)" strokeWidth="1.5" strokeDasharray="3 5" />
        {Array.from({ length: 11 }).map((_, i) => {
          const a = Math.PI - (i / 10) * Math.PI;
          const x1 = 64 + Math.cos(a) * 44, y1 = 64 - Math.sin(a) * 44;
          const x2 = 64 + Math.cos(a) * 52, y2 = 64 - Math.sin(a) * 52;
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={i >= 8 ? "var(--sage)" : i <= 2 ? "var(--red)" : "var(--ink2)"} strokeWidth="2.5" />;
        })}
        <g className="needle" style={{ ["--deg" as string]: `${deg}deg` }}>
          <line x1="64" y1="64" x2="64" y2="24" stroke="var(--copper)" strokeWidth="4" strokeLinecap="round" />
        </g>
        <circle cx="64" cy="64" r="7" fill="var(--ink)" />
        <text x="64" y="98" textAnchor="middle" fontFamily="var(--mono)" fontWeight="700" fontSize="17" fill="var(--ink)">{Math.round(value * 100)}%</text>
      </svg>
      <div className="mono" style={{ fontSize: 11, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--ink2)" }}>{label}</div>
    </div>
  );
}

export default function Studio() {
  const router = useRouter();
  const [section, setSection] = useState<Section>("dashboard");
  const [prompts, setPrompts] = useState<Prompt[]>(SEED_PROMPTS);
  const [datasets, setDatasets] = useState<Dataset[]>(SEED_DATASETS);
  const [runs, setRuns] = useState<EvalRun[]>(() => seedEvalHistory());
  const [traces, setTraces] = useState<Trace[]>(SEED_TRACES);
  const [keys, setKeys] = useState<Keys>({ groq: "", gemini: "", openai: "", anthropic: "" });
  const [defaultModel, setDefaultModel] = useState("llama-3.3-70b-versatile");
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [palette, setPalette] = useState(false);
  const [paletteQ, setPaletteQ] = useState("");
  const [selPrompt, setSelPrompt] = useState<string>(SEED_PROMPTS[0].id);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("pf-session")) { router.push("/login"); return; }
    try {
      const raw = localStorage.getItem(LS);
      if (raw) {
        const s = JSON.parse(raw);
        if (s.prompts?.length) setPrompts(s.prompts);
        if (s.datasets?.length) setDatasets(s.datasets);
        if (s.runs?.length) setRuns(s.runs);
        if (s.traces?.length) setTraces(s.traces);
        if (s.keys) setKeys(s.keys);
        if (s.defaultModel) setDefaultModel(s.defaultModel);
      }
    } catch { /* fresh seed */ }
    setLoaded(true);
  }, [router]);
  useEffect(() => {
    if (!loaded) return;
    localStorage.setItem(LS, JSON.stringify({ prompts, datasets, runs, traces, keys, defaultModel }));
  }, [loaded, prompts, datasets, runs, traces, keys, defaultModel]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((p) => !p); }
      if (e.key === "Escape") setPalette(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const toast = useCallback((msg: string, undo?: () => void) => {
    const id = uid("t");
    setToasts((t) => [...t, { id, msg, undo }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  }, []);
  const anyKey = Object.values(keys).some(Boolean);
  const promptById = (id: string) => prompts.find((p) => p.id === id) ?? prompts[0];

  /** Run one completion on the chosen engine. Free = real Pollinations call ($0);
      on failure it falls back to demo and says so in `note` + engine label. */
  const complete = useCallback(async (
    prompt: Prompt, version: number, vars: Record<string, string>,
    model: string, temp: number, topP: number, maxTokens: number, engine: Engine = "demo"
  ) => {
    const body = prompt.versions.find((v) => v.v === version)?.body ?? "";
    const rendered = render(body, vars);
    const t0 = performance.now();
    let output: string; let used: Engine = engine; let note = ""; let usedModel = model;
    if (engine === "free") {
      try { output = await freeCall(rendered); usedModel = "pollinations-free"; }
      catch (e) {
        output = demoRespond(prompt, version, vars); used = "demo";
        note = `Free engine unavailable (${(e as Error).message}) — demo fallback, labelled honestly.`;
      }
    } else if (engine === "byok") {
      const provider = modelById(model).provider.toLowerCase() as keyof Keys;
      if (!keys[provider]) throw new Error(`No ${modelById(model).provider} key saved — add one in Settings, or use the free engine.`);
      output = await liveCall(model, rendered, temp, topP, maxTokens, keys);
    } else { await sleep(260 + Math.random() * 420); output = demoRespond(prompt, version, vars); }
    const latencyMs = Math.round(performance.now() - t0);
    const tin = estTokens(rendered), tout = estTokens(output);
    const cost = used === "free" ? 0 : costOf(usedModel, tin, tout);
    return { output, latencyMs, tin, tout, cost, live: used !== "demo", rendered, engine: used, note, model: usedModel };
  }, [keys]);

  const addTrace = useCallback((t: Omit<Trace, "id" | "at">) => {
    setTraces((prev) => [{ ...t, id: uid("tr"), at: new Date().toISOString().slice(0, 16).replace("T", " ") }, ...prev]);
  }, []);

  const nav: { id: Section; label: string; ico: string }[] = [
    { id: "dashboard", label: "Dashboard", ico: "▦" },
    { id: "prompts", label: "Prompt library", ico: "⚒" },
    { id: "playground", label: "Playground", ico: "▶" },
    { id: "datasets", label: "Datasets", ico: "▤" },
    { id: "evals", label: "Eval runs", ico: "◉" },
    { id: "traces", label: "Traces", ico: "≋" },
    { id: "settings", label: "Settings & keys", ico: "⚙" },
  ];
  const go = (s: Section) => { setSection(s); setPalette(false); window.scrollTo({ top: 0 }); };
  const openPrompt = (id: string) => { setSelPrompt(id); go("prompt"); };

  const paletteItems = [
    ...nav.map((n) => ({ label: `Go to ${n.label}`, hint: "section", act: () => go(n.id) })),
    ...prompts.map((p) => ({ label: p.name, hint: `prompt · v${p.active}`, act: () => openPrompt(p.id) })),
    ...datasets.map((d) => ({ label: d.name, hint: `dataset · ${d.cases.length} cases`, act: () => go("datasets") })),
  ].filter((i) => i.label.toLowerCase().includes(paletteQ.toLowerCase()));

  return (
    <div className="shell">
      <aside className="side">
        <Link href="/" className="logo"><img src="/logo.png" alt="PromptForge anvil logo" width={44} height={44} /><span>Prompt<em>Forge</em></span></Link>
        <div className="workshop">POSTER № 01 · LAHORE<br/>PROMPT / FORGE / PROVE</div>
        <nav>
          {nav.map((n) => (
            <button key={n.id} className={section === n.id || (n.id === "prompts" && section === "prompt") ? "on" : ""} onClick={() => go(n.id)}>
              <span className="ico">{n.ico}</span>{n.label}
            </button>
          ))}
        </nav>
        <div className="side-foot">
          <span className="mode-badge live"><i />Free live AI ready{anyKey ? " · BYOK saved" : ""}</span>
          <p style={{ marginTop: 14, color: "#a68f68", fontSize: 12.5 }}>
            Press <span className="kbd">⌘K</span> to jump anywhere.
          </p>
          <button onClick={() => { localStorage.removeItem("pf-session"); router.push("/login"); }}
            style={{ background: "none", border: "none", color: "#d8c9a8", marginTop: 12, fontWeight: 600, padding: 0 }}>
            Sign out →
          </button>
        </div>
      </aside>

      <main className="main">
        {section === "dashboard" && <Dashboard prompts={prompts} runs={runs} traces={traces} go={go} openPrompt={openPrompt} />}
        {section === "prompts" && (
          <Library prompts={prompts} setPrompts={setPrompts} openPrompt={openPrompt} toast={toast} />
        )}
        {section === "prompt" && (
          <PromptDetail key={selPrompt} prompt={promptById(selPrompt)} prompts={prompts} setPrompts={setPrompts}
            toast={toast} go={go} datasets={datasets} />
        )}
        {section === "playground" && (
          <Playground prompts={prompts} keys={keys} defaultModel={defaultModel} complete={complete}
            addTrace={addTrace} toast={toast} initialPrompt={selPrompt} />
        )}
        {section === "datasets" && (
          <Datasets datasets={datasets} setDatasets={setDatasets} prompts={prompts} toast={toast} go={go} />
        )}
        {section === "evals" && (
          <Evals prompts={prompts} datasets={datasets} runs={runs} setRuns={setRuns} complete={complete}
            addTrace={addTrace} toast={toast} defaultModel={defaultModel} />
        )}
        {section === "traces" && <Traces traces={traces} setTraces={setTraces} toast={toast} />}
        {section === "settings" && (
          <Settings keys={keys} setKeys={setKeys} defaultModel={defaultModel} setDefaultModel={setDefaultModel}
            toast={toast} reset={() => {
              setPrompts(SEED_PROMPTS); setDatasets(SEED_DATASETS); setRuns(seedEvalHistory()); setTraces(SEED_TRACES);
              toast("Demo data reset to the original seed.");
            }} />
        )}
      </main>

      {palette && (
        <div className="palette-bg" onClick={() => setPalette(false)}>
          <div className="palette" onClick={(e) => e.stopPropagation()}>
            <input autoFocus placeholder="Jump to a bench, prompt or dataset…" value={paletteQ}
              onChange={(e) => setPaletteQ(e.target.value)} aria-label="Command palette search" />
            <div style={{ maxHeight: 360, overflowY: "auto" }}>
              {paletteItems.slice(0, 12).map((i, ix) => (
                <button key={ix} className="item" onClick={i.act}><span>{i.label}</span><span className="mono" style={{ fontSize: 12, color: "var(--ink2)" }}>{i.hint}</span></button>
              ))}
              {!paletteItems.length && <p style={{ padding: 20, color: "var(--ink2)" }}>Nothing on that shelf.</p>}
            </div>
          </div>
        </div>
      )}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast"><span>{t.msg}</span>
            {t.undo && <button onClick={() => { t.undo!(); setToasts((x) => x.filter((y) => y.id !== t.id)); }}>Undo</button>}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ================= dashboard ================= */
function Dashboard({ prompts, runs, traces, go, openPrompt }: {
  prompts: Prompt[]; runs: EvalRun[]; traces: Trace[]; go: (s: Section) => void; openPrompt: (id: string) => void;
}) {
  const sorted = [...runs].sort((a, b) => a.at.localeCompare(b.at));
  const latestByPrompt = new Map<string, EvalRun>();
  sorted.forEach((r) => latestByPrompt.set(r.promptId, r));
  const avgPass = latestByPrompt.size
    ? [...latestByPrompt.values()].reduce((a, r) => a + r.passRate, 0) / latestByPrompt.size : 0;
  const totalCost = traces.reduce((a, t) => a + t.cost, 0) + runs.reduce((a, r) => a + r.totalCost, 0);
  const costByModel = useMemo(() => {
    const m = new Map<string, number>();
    traces.forEach((t) => m.set(t.model, (m.get(t.model) ?? 0) + t.cost));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [traces]);
  const maxCost = Math.max(...costByModel.map(([, c]) => c), 0.000001);
  const regressions = useMemo(() => {
    const out: { prompt: string; from: number; to: number; at: string }[] = [];
    const prev = new Map<string, EvalRun>();
    sorted.forEach((r) => {
      const p = prev.get(r.promptId);
      if (p && r.passRate < p.passRate - 0.001)
        out.push({ prompt: prompts.find((x) => x.id === r.promptId)?.name ?? r.promptId, from: p.passRate, to: r.passRate, at: r.at });
      prev.set(r.promptId, r);
    });
    return out.reverse();
  }, [sorted, prompts]);
  const mostUsed = [...prompts].sort((a, b) => b.uses - a.uses).slice(0, 5);

  return (
    <div>
      <div className="page-head">
        <div><p className="eyebrow">Dashboard — poster № 01</p><h1>Prove it <em>today.</em></h1></div>
        <button className="btn ember" onClick={() => go("evals")}>Run an eval →</button>
      </div>
      <p className="page-sub">Pass rates from the latest run of each prompt, what the models have cost so far,
        and anything that got worse while you were away.</p>
      <div className="grid4" style={{ marginBottom: 26 }}>
        <div className="stat"><div className="s-label">Prompts on the bench</div><div className="s-value">{prompts.length}</div><div className="s-note">{prompts.reduce((a, p) => a + p.versions.length, 0)} stamped versions</div></div>
        <div className="stat"><div className="s-label">Avg pass rate (latest)</div><div className="s-value">{Math.round(avgPass * 100)}%</div><div className="s-note">across {latestByPrompt.size} evaluated prompts</div></div>
        <div className="stat"><div className="s-label">Eval runs</div><div className="s-value">{runs.length}</div><div className="s-note">{runs.reduce((a, r) => a + r.results.length, 0)} cases scored</div></div>
        <div className="stat"><div className="s-label">Model spend tracked</div><div className="s-value" style={{ fontSize: 32 }}>{fmtCost(totalCost)}</div><div className="s-note">{traces.length} traces · demo prices</div></div>
      </div>

      {regressions.length > 0 && (
        <div className="alert" role="alert">
          <span className="stamp red">Regression</span>
          <div>{regressions.map((r, i) => (
            <p key={i}><b>{r.prompt}</b> dropped {Math.round(r.from * 100)}% → {Math.round(r.to * 100)}% on {r.at.slice(0, 10)}. Check the diff before shipping.</p>
          ))}</div>
        </div>
      )}

      <div className="grid2">
        <section className="panel">
          <h2>Pass-rate trend</h2>
          <p className="panel-sub">Every eval run, oldest to newest. Bars are pass rate; hover for the prompt.</p>
          <div className="bar-chart">
            {sorted.slice(-10).map((r) => (
              <div className="bar-col" key={r.id} title={`${prompts.find((p) => p.id === r.promptId)?.name} v${r.version} — ${Math.round(r.passRate * 100)}%`}>
                <div className="bar" style={{ height: `${Math.max(6, r.passRate * 100)}%` }}>
                  <small>{Math.round(r.passRate * 100)}%</small>
                </div>
                <span className="blab">v{r.version}<br />{r.at.slice(5, 10)}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="panel">
          <h2>Cost by model</h2>
          <p className="panel-sub">From traces, at list prices. The 8B workhorse earns its keep.</p>
          {costByModel.map(([model, c]) => (
            <div key={model} style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 14 }}>
                <span className="mono" style={{ minWidth: 0, overflowWrap: "anywhere" }}>{modelById(model).label}</span>
                <b className="mono">{fmtCost(c)}</b>
              </div>
              <div className="meter" style={{ marginTop: 6 }}><i style={{ width: `${(c / maxCost) * 100}%` }} /></div>
            </div>
          ))}
          <div className="ruler" style={{ marginTop: 20 }} />
          <h2 style={{ marginTop: 18 }}>Most-used prompts</h2>
          {mostUsed.map((p) => (
            <button key={p.id} onClick={() => openPrompt(p.id)}
              style={{ display: "flex", justifyContent: "space-between", width: "100%", background: "none", border: "none", borderBottom: "1.5px dashed var(--line2)", padding: "11px 2px", textAlign: "left", fontSize: 15 }}>
              <span style={{ minWidth: 0 }}><b style={{ fontFamily: "var(--serif)" }}>{p.name}</b> <span className="stamp">v{p.active}</span></span>
              <span className="mono">{p.uses.toLocaleString()} uses</span>
            </button>
          ))}
        </section>
      </div>

      <section className="panel">
        <h2>Latest eval runs</h2>
        <p className="panel-sub">Newest first. Open Eval runs to re-run or compare versions.</p>
        <div className="table-wrap"><table>
          <thead><tr><th>Prompt</th><th>Version</th><th>Model</th><th>Pass</th><th>Score</th><th>Avg latency</th><th>Cost</th><th>When</th></tr></thead>
          <tbody>
            {[...sorted].reverse().slice(0, 6).map((r) => (
              <tr key={r.id}>
                <td><b>{prompts.find((p) => p.id === r.promptId)?.name}</b></td>
                <td><span className="stamp">v{r.version}</span></td>
                <td className="mono" style={{ fontSize: 12.5 }}>{r.engine === "free" ? "Live free AI" : modelById(r.model).label}</td>
                <td><span className={`pill ${r.passRate >= 0.8 ? "ok" : r.passRate >= 0.5 ? "warn" : "bad"}`}>{Math.round(r.passRate * 100)}%</span></td>
                <td className="mono">{r.avgScore.toFixed(2)}</td>
                <td className="mono">{r.avgLatency} ms</td>
                <td className="mono">{fmtCost(r.totalCost)}</td>
                <td className="mono" style={{ fontSize: 12.5 }}>{r.at}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </div>
  );
}

/* ================= library ================= */
function Library({ prompts, setPrompts, openPrompt, toast }: {
  prompts: Prompt[]; setPrompts: React.Dispatch<React.SetStateAction<Prompt[]>>;
  openPrompt: (id: string) => void; toast: (m: string, u?: () => void) => void;
}) {
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("all");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", tags: "", body: "You are a helpful assistant.\n\nTask: {{task}}\n\nAnswer plainly." });
  const tags = ["all", ...Array.from(new Set(prompts.flatMap((p) => p.tags)))];
  const shown = prompts.filter((p) =>
    (tag === "all" || p.tags.includes(tag)) &&
    (p.name + p.slug + p.tags.join(" ")).toLowerCase().includes(q.toLowerCase()));
  const create = () => {
    if (!form.name.trim()) return;
    const slug = form.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const p: Prompt = {
      id: uid("p"), name: form.name.trim(), slug, intent: "custom",
      tags: form.tags.split(",").map((t) => t.trim()).filter(Boolean),
      versions: [{ v: 1, body: form.body, note: "first strike", author: "You", at: new Date().toISOString().slice(0, 10) }],
      active: 1, uses: 0, updated: new Date().toISOString().slice(0, 10),
    };
    setPrompts((prev) => [p, ...prev]); setCreating(false); toast(`“${p.name}” struck as v1.`);
    openPrompt(p.id);
  };
  const importJSON = (file: File) => {
    file.text().then((text) => {
      try {
        const data = JSON.parse(text);
        const list: Prompt[] = Array.isArray(data) ? data : [data];
        const clean = list.filter((p) => p.name && p.versions?.length).map((p) => ({ ...p, id: uid("p") }));
        if (!clean.length) throw new Error("empty");
        setPrompts((prev) => [...clean, ...prev]);
        toast(`Imported ${clean.length} prompt${clean.length > 1 ? "s" : ""}.`);
      } catch { toast("That file is not a PromptForge export."); }
    });
  };
  return (
    <div>
      <div className="page-head">
        <div><p className="eyebrow">Prompt library</p><h1>Every version <em>stamped.</em></h1></div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <label className="btn ghost small" style={{ cursor: "pointer" }}>Import JSON
            <input type="file" accept=".json" hidden onChange={(e) => e.target.files?.[0] && importJSON(e.target.files[0])} />
          </label>
          <button className="btn ghost small" onClick={() => download("promptforge-prompts.json", JSON.stringify(prompts, null, 2), "application/json")}>Export all</button>
          <button className="btn ember small" onClick={() => setCreating(true)}>+ New prompt</button>
        </div>
      </div>
      <p className="page-sub">{prompts.length} prompts, {prompts.reduce((a, p) => a + p.versions.length, 0)} versions between them.
        Click a card to see its history, diff and rollback.</p>
      <div className="toolbar">
        <div className="grow"><input className="search" placeholder="Search name, slug or tag…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search prompts" /></div>
      </div>
      <div className="chip-row" style={{ marginBottom: 24 }}>
        {tags.map((t) => <button key={t} className={`chip ${tag === t ? "on" : ""}`} onClick={() => setTag(t)}>{t}</button>)}
      </div>
      {!shown.length && <div className="empty"><h3>Nothing on that shelf</h3><p>Try another search, or strike a new prompt.</p></div>}
      <div className="grid2">
        {shown.map((p) => (
          <button key={p.id} className="prompt-card" onClick={() => openPrompt(p.id)}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <div style={{ minWidth: 0 }}><h3>{p.name}</h3><span className="slug">{p.slug}</span></div>
              <span className="stamp">v{p.active} active</span>
            </div>
            <pre>{p.versions.find((v) => v.v === p.active)?.body}</pre>
            <div className="card-foot">
              {p.tags.map((t) => <span key={t} className="tag">{t}</span>)}
              <span className="mono" style={{ marginLeft: "auto", fontSize: 12.5, color: "var(--ink2)" }}>
                {p.versions.length} versions · {p.uses.toLocaleString()} uses
              </span>
            </div>
          </button>
        ))}
      </div>
      {creating && (
        <div className="modal-bg" onClick={() => setCreating(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Strike a new prompt</h2>
            <div className="field"><label>Name</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Invoice chaser — polite but firm" autoFocus /></div>
            <div className="field"><label>Tags (comma separated)</label>
              <input value={form.tags} onChange={(e) => setForm({ ...form, tags: e.target.value })} placeholder="finance, urdu-english" /></div>
            <div className="field"><label>Prompt body — use {"{{variables}}"}</label>
              <textarea rows={8} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></div>
            <p className="mono" style={{ fontSize: 12.5, color: "var(--ink2)", marginBottom: 18 }}>
              Variables detected: {varsOf(form.body).join(", ") || "none yet"}
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button className="btn ember" onClick={create} disabled={!form.name.trim()}>Strike v1</button>
              <button className="btn ghost" onClick={() => setCreating(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= prompt detail ================= */
function PromptDetail({ prompt, prompts, setPrompts, toast, go, datasets }: {
  prompt: Prompt; prompts: Prompt[]; setPrompts: React.Dispatch<React.SetStateAction<Prompt[]>>;
  toast: (m: string, u?: () => void) => void; go: (s: Section) => void; datasets: Dataset[];
}) {
  const [diffA, setDiffA] = useState(Math.max(1, prompt.active - 1));
  const [diffB, setDiffB] = useState(prompt.active);
  const [editing, setEditing] = useState(false);
  const activeBody = prompt.versions.find((v) => v.v === prompt.active)?.body ?? "";
  const [draft, setDraft] = useState(activeBody);
  const [note, setNote] = useState("");
  const diff = useMemo(() => diffLines(
    prompt.versions.find((v) => v.v === diffA)?.body ?? "",
    prompt.versions.find((v) => v.v === diffB)?.body ?? ""), [prompt, diffA, diffB]);
  const patch = (fn: (p: Prompt) => Prompt) => setPrompts((prev) => prev.map((p) => (p.id === prompt.id ? fn(p) : p)));
  const saveVersion = () => {
    const nv = Math.max(...prompt.versions.map((v) => v.v)) + 1;
    patch((p) => ({
      ...p, active: nv, updated: new Date().toISOString().slice(0, 10),
      versions: [...p.versions, { v: nv, body: draft, note: note || "edit", author: "You", at: new Date().toISOString().slice(0, 10) }],
    }));
    setEditing(false); setDiffA(prompt.active); setDiffB(nv);
    toast(`v${nv} struck and made active. Run an eval before it meets customers.`);
  };
  const rollback = (v: number) => {
    const prevActive = prompt.active;
    patch((p) => ({ ...p, active: v }));
    toast(`Rolled back to v${v}.`, () => patch((p) => ({ ...p, active: prevActive })));
  };
  const duplicate = () => {
    const copy: Prompt = { ...prompt, id: uid("p"), name: `${prompt.name} (copy)`, slug: `${prompt.slug}-copy`, uses: 0 };
    setPrompts((prev) => [copy, ...prev]); toast("Duplicated to the library shelf.");
  };
  const remove = () => {
    const snapshot = prompts;
    setPrompts((prev) => prev.filter((p) => p.id !== prompt.id));
    toast(`“${prompt.name}” melted down.`, () => setPrompts(snapshot));
    go("prompts");
  };
  const linked = datasets.filter((d) => d.promptId === prompt.id);
  return (
    <div>
      <button className="btn ghost small" onClick={() => go("prompts")} style={{ marginBottom: 20 }}>← Library</button>
      <div className="page-head">
        <div style={{ minWidth: 0 }}>
          <p className="eyebrow">{prompt.slug} · {prompt.uses.toLocaleString()} uses · updated {prompt.updated}</p>
          <h1>{prompt.name}</h1>
        </div>
        <span className="stamp" style={{ fontSize: 14, padding: "6px 14px" }}>v{prompt.active} active</span>
      </div>
      <div className="chip-row" style={{ margin: "14px 0 24px" }}>
        {prompt.tags.map((t) => <span key={t} className="tag">{t}</span>)}
        {varsOf(activeBody).map((v) => <span key={v} className="tag" style={{ borderColor: "var(--copper)", color: "var(--copper-d)" }}>{`{{${v}}}`}</span>)}
      </div>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 26 }}>
        <button className="btn ember small" onClick={() => { setDraft(activeBody); setEditing(true); }}>Edit → new version</button>
        <button className="btn small" onClick={() => go("playground")}>Open in playground</button>
        <button className="btn ghost small" onClick={() => go("evals")}>Run eval{linked.length ? ` (${linked[0].cases.length} cases)` : ""}</button>
        <button className="btn ghost small" onClick={duplicate}>Duplicate</button>
        <button className="btn ghost small" onClick={() => download(`${prompt.slug}.json`, JSON.stringify(prompt, null, 2), "application/json")}>Export JSON</button>
        <button className="btn ghost small" onClick={remove} style={{ color: "var(--red)" }}>Delete</button>
      </div>

      <div className="grid2">
        <section className="panel">
          <h2>Active version — v{prompt.active}</h2>
          <p className="panel-sub">{prompt.versions.find((v) => v.v === prompt.active)?.note}</p>
          <div className="output-box" style={{ minHeight: 0 }}>{activeBody}</div>
          <div className="meta-strip">
            <span>tokens ≈ <b>{estTokens(activeBody)}</b></span>
            <span>variables <b>{varsOf(activeBody).length}</b></span>
            <span>datasets <b>{linked.length}</b></span>
          </div>
        </section>
        <section className="panel">
          <h2>Version history</h2>
          <p className="panel-sub">Every strike, who swung the hammer, and why.</p>
          {[...prompt.versions].reverse().map((v) => (
            <div key={v.v} style={{ display: "flex", gap: 14, alignItems: "flex-start", padding: "13px 0", borderBottom: "1.5px dashed var(--line2)" }}>
              <span className={`stamp ${v.v === prompt.active ? "green" : ""}`}>v{v.v}</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <b>{v.note}</b>
                <div className="mono" style={{ fontSize: 12, color: "var(--ink2)" }}>{v.author} · {v.at} · ≈{estTokens(v.body)} tokens</div>
              </div>
              {v.v !== prompt.active && <button className="btn ghost small" onClick={() => rollback(v.v)}>Roll back</button>}
            </div>
          ))}
        </section>
      </div>

      <section className="panel">
        <h2>Diff — compare any two strikes</h2>
        <div className="toolbar" style={{ marginTop: 14 }}>
          <select className="inline" value={diffA} onChange={(e) => setDiffA(+e.target.value)} aria-label="Diff from version">
            {prompt.versions.map((v) => <option key={v.v} value={v.v}>from v{v.v}</option>)}
          </select>
          <span className="mono">→</span>
          <select className="inline" value={diffB} onChange={(e) => setDiffB(+e.target.value)} aria-label="Diff to version">
            {prompt.versions.map((v) => <option key={v.v} value={v.v}>to v{v.v}</option>)}
          </select>
          <span className="mono" style={{ fontSize: 13, color: "var(--ink2)" }}>
            +{diff.filter((l) => l.type === "add").length} lines · −{diff.filter((l) => l.type === "del").length} lines
          </span>
        </div>
        <div style={{ border: "1.5px solid var(--line2)", background: "#fffdf6", padding: "14px 8px", overflowX: "auto" }}>
          {diff.map((l, i) => (
            <div key={i} className={`diff-line ${l.type}`}>
              <span className="sign">{l.type === "add" ? "+" : l.type === "del" ? "−" : "·"}</span>{l.text || " "}
            </div>
          ))}
        </div>
      </section>

      {editing && (
        <div className="modal-bg" onClick={() => setEditing(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>Edit → strike v{Math.max(...prompt.versions.map((v) => v.v)) + 1}</h2>
            <div className="field"><label>Prompt body</label>
              <textarea rows={12} value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus /></div>
            <div className="field"><label>Change note (future you says thanks)</label>
              <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. refund branch + sign-off" /></div>
            <p className="mono" style={{ fontSize: 12.5, color: "var(--ink2)", marginBottom: 18 }}>
              Variables: {varsOf(draft).join(", ") || "none"} · ≈{estTokens(draft)} tokens
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button className="btn ember" onClick={saveVersion} disabled={draft === activeBody}>Strike new version</button>
              <button className="btn ghost" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= playground ================= */
function Playground({ prompts, keys, defaultModel, complete, addTrace, toast, initialPrompt }: {
  prompts: Prompt[]; keys: Keys; defaultModel: string;
  complete: (p: Prompt, v: number, vars: Record<string, string>, m: string, t: number, tp: number, mt: number, e?: Engine) =>
    Promise<{ output: string; latencyMs: number; tin: number; tout: number; cost: number; live: boolean; rendered: string; engine: Engine; note: string; model: string }>;
  addTrace: (t: Omit<Trace, "id" | "at">) => void; toast: (m: string, u?: () => void) => void; initialPrompt: string;
}) {
  const [promptId, setPromptId] = useState(initialPrompt);
  const prompt = prompts.find((p) => p.id === promptId) ?? prompts[0];
  const [version, setVersion] = useState(prompt.active);
  const [model, setModel] = useState(defaultModel);
  const [temp, setTemp] = useState(0.4); const [topP, setTopP] = useState(0.95); const [maxTokens, setMaxTokens] = useState(512);
  const [vars, setVars] = useState<Record<string, string>>({});
  const [output, setOutput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [meta, setMeta] = useState<{ latencyMs: number; tin: number; tout: number; cost: number; live: boolean; engine: Engine; note: string } | null>(null);
  const [engine, setEngine] = useState<Engine>("free");
  const [history, setHistory] = useState<{ at: string; prompt: string; model: string; cost: number; latencyMs: number }[]>([]);
  const body = prompt.versions.find((v) => v.v === version)?.body ?? "";
  const varNames = varsOf(body);
  const live = engine === "free" || (engine === "byok" && !!keys[modelById(model).provider.toLowerCase() as keyof Keys]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const pickPrompt = (id: string) => {
    setPromptId(id);
    const p = prompts.find((x) => x.id === id)!;
    setVersion(p.active); setVars({}); setOutput(""); setMeta(null);
  };
  const run = async () => {
    setStreaming(true); setOutput(""); setMeta(null);
    try {
      const r = await complete(prompt, version, vars, model, temp, topP, maxTokens, engine);
      let i = 0;
      if (timer.current) clearInterval(timer.current);
      timer.current = setInterval(() => {
        i += 3; setOutput(r.output.slice(0, i));
        if (i >= r.output.length) { if (timer.current) clearInterval(timer.current); setStreaming(false); }
      }, 14);
      setMeta(r);
      addTrace({
        promptName: prompt.name, version, model: r.model, engine: r.engine, status: r.latencyMs > 3000 ? "slow" : "ok",
        input: Object.entries(vars).map(([k, v]) => `${k}: ${v}`).join(" · ") || r.rendered.slice(0, 140),
        output: r.output, tokensIn: r.tin, tokensOut: r.tout, cost: r.cost, latencyMs: r.latencyMs, temp, live: r.live,
      });
      setHistory((h) => [{ at: new Date().toLocaleTimeString(), prompt: `${prompt.slug} v${version}`, model, cost: r.cost, latencyMs: r.latencyMs }, ...h].slice(0, 6));
    } catch (e) {
      setStreaming(false);
      setOutput(`⚠ ${(e as Error).message}`);
      toast("Call failed — check the key in Settings, or use the free engine.");
    }
  };
  return (
    <div>
      <div className="page-head">
        <div><p className="eyebrow">Playground — live free AI</p><h1>Run it. <em>Read it.</em></h1></div>
        <span className={`mode-badge ${live ? "live" : ""}`} style={{ color: "var(--ink)", borderColor: "var(--line2)" }}>
          <i />{engine === "free" ? "Live free AI · Pollinations · $0.00" : engine === "byok" ? (live ? `Live · ${modelById(model).provider} key` : "BYOK · no key saved for this provider") : "Demo engine · offline, labelled"}
        </span>
      </div>
      <p className="page-sub">Default engine is <b>Live free AI</b> (Pollinations, no key, $0.00) — a real model answers.
        If the free service is rate-limited, the run falls back to the demo engine and says so. BYOK and demo stay available.</p>
      <div className="grid2">
        <section className="panel">
          <div className="field"><label>Engine — who actually answers</label>
            <div className="engine-row" role="radiogroup" aria-label="Engine">
              {([["free", "Live free AI", "Pollinations · no key · $0"], ["byok", "My key (BYOK)", "Groq / Gemini / OpenAI / Anthropic"], ["demo", "Demo engine", "offline · labelled demo"]] as [Engine, string, string][]).map(([id, label, sub]) => (
                <button key={id} type="button" role="radio" aria-checked={engine === id}
                  className={`engine-card ${engine === id ? "on" : ""}`} onClick={() => setEngine(id)}>
                  <b>{label}</b><small>{sub}</small>
                </button>
              ))}
            </div></div>
          <div className="field"><label>Prompt</label>
            <select value={promptId} onChange={(e) => pickPrompt(e.target.value)}>
              {prompts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <div className="field"><label>Version</label>
              <select value={version} onChange={(e) => setVersion(+e.target.value)}>
                {prompt.versions.map((v) => <option key={v.v} value={v.v}>v{v.v}{v.v === prompt.active ? " (active)" : ""} — {v.note}</option>)}
              </select></div>
            <div className="field"><label>Model</label>
              <select value={model} onChange={(e) => setModel(e.target.value)}>
                {MODELS.filter((m) => m.provider !== "Pollinations").map((m) => <option key={m.id} value={m.id}>{m.label} · {m.provider} · ${m.inPer1M}/${m.outPer1M} per 1M</option>)}
              </select></div>
          </div>
          {varNames.map((name) => (
            <div className="field" key={name}><label>{`{{${name}}}`}</label>
              <textarea rows={name === "code" || name === "notes" ? 5 : 2} value={vars[name] ?? ""}
                onChange={(e) => setVars({ ...vars, [name]: e.target.value })}
                placeholder={name === "message" ? "mera parcel 3 din se nahi aya…" : `value for ${name}`} /></div>
          ))}
          {!varNames.length && <p style={{ color: "var(--ink2)", marginBottom: 16 }}>This prompt has no variables — run it as-is.</p>}
          <div className="slider-row"><label>Temperature</label>
            <input type="range" min={0} max={2} step={0.05} value={temp} onChange={(e) => setTemp(+e.target.value)} aria-label="Temperature" />
            <output>{temp.toFixed(2)}</output></div>
          <div className="slider-row"><label>Top-p</label>
            <input type="range" min={0} max={1} step={0.01} value={topP} onChange={(e) => setTopP(+e.target.value)} aria-label="Top P" />
            <output>{topP.toFixed(2)}</output></div>
          <div className="slider-row"><label>Max tokens</label>
            <input type="range" min={64} max={4096} step={64} value={maxTokens} onChange={(e) => setMaxTokens(+e.target.value)} aria-label="Max tokens" />
            <output>{maxTokens}</output></div>
          <button className="btn ember" onClick={run} disabled={streaming} style={{ marginTop: 12 }}>
            {streaming ? (engine === "free" ? "Calling free AI…" : "Forging…") : engine === "free" ? "▶ Run · Live free AI ($0)" : `▶ Run on ${modelById(model).label}`}
          </button>
          <p className="mono" style={{ fontSize: 12, color: "var(--ink2)", marginTop: 14 }}>
            rendered prompt ≈ {estTokens(render(body, vars))} tokens · context {modelById(model).ctx}
          </p>
        </section>
        <section>
          <div className="output-box" aria-live="polite">
            {output || <span style={{ color: "#a68f68" }}>Output will stream here. Try the courier prompt with a Roman Urdu complaint.</span>}
            {streaming && <span className="cursor" />}
          </div>
          {meta && (
            <div className="meta-strip">
              <span>latency <b>{meta.latencyMs} ms</b></span>
              <span>tokens <b>{meta.tin} in / {meta.tout} out</b></span>
              <span>cost <b>{fmtCost(meta.cost)}</b></span>
              <span>engine <b>{meta.engine === "free" ? "live free AI" : meta.engine === "byok" ? "live BYOK" : "demo"}</b></span>
              <button onClick={() => { navigator.clipboard?.writeText(output); toast("Output copied."); }}
                style={{ background: "none", border: "none", fontWeight: 700, textDecoration: "underline", color: "var(--copper-d)" }}>Copy output</button>
            </div>
          )}
          {meta?.note && <p className="fallback-note" role="status">⚠ {meta.note}</p>}
          {history.length > 0 && (
            <div className="panel" style={{ marginTop: 24 }}>
              <h2 style={{ fontSize: 20 }}>This session</h2>
              {history.map((h, i) => (
                <div key={i} className="mono" style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", borderBottom: "1.5px dashed var(--line2)", fontSize: 12.5 }}>
                  <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{h.at} · {h.prompt}</span>
                  <span>{h.latencyMs} ms · {fmtCost(h.cost)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* ================= datasets ================= */
function Datasets({ datasets, setDatasets, prompts, toast, go }: {
  datasets: Dataset[]; setDatasets: React.Dispatch<React.SetStateAction<Dataset[]>>;
  prompts: Prompt[]; toast: (m: string, u?: () => void) => void; go: (s: Section) => void;
}) {
  const [sel, setSel] = useState(datasets[0]?.id);
  const ds = datasets.find((d) => d.id === sel) ?? datasets[0];
  const [editing, setEditing] = useState<Case | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: "", promptId: prompts[0].id });
  if (!ds) return <div className="empty"><h3>No datasets yet</h3></div>;
  const prompt = prompts.find((p) => p.id === ds.promptId);
  const varNames = Array.from(new Set(ds.cases.flatMap((c) => Object.keys(c.vars))));
  const patch = (fn: (d: Dataset) => Dataset) => setDatasets((prev) => prev.map((d) => (d.id === ds.id ? fn(d) : d)));
  const saveCase = () => {
    if (!editing) return;
    patch((d) => ({
      ...d,
      cases: d.cases.some((c) => c.id === editing.id)
        ? d.cases.map((c) => (c.id === editing.id ? editing : c))
        : [...d.cases, editing],
    }));
    setEditing(null); toast("Case saved to the dataset.");
  };
  const deleteCase = (id: string) => {
    const snapshot = datasets;
    patch((d) => ({ ...d, cases: d.cases.filter((c) => c.id !== id) }));
    toast("Case removed.", () => setDatasets(snapshot));
  };
  const exportCSV = () => {
    const rows = [[...varNames, "expected"], ...ds.cases.map((c) => [...varNames.map((v) => c.vars[v] ?? ""), c.expected])];
    download(`${ds.id}.csv`, toCSV(rows), "text/csv"); toast("Dataset exported as CSV.");
  };
  const importCSV = (file: File) => {
    file.text().then((text) => {
      const rows = parseCSV(text);
      if (rows.length < 2) { toast("CSV needs a header row plus at least one case."); return; }
      const head = rows[0].map((h) => h.trim());
      const expIdx = head.indexOf("expected");
      const cases: Case[] = rows.slice(1).map((r) => {
        const vars: Record<string, string> = {};
        head.forEach((h, i) => { if (i !== expIdx) vars[h] = r[i] ?? ""; });
        return { id: uid("c"), vars, expected: expIdx >= 0 ? r[expIdx] ?? "" : "" };
      });
      patch((d) => ({ ...d, cases: [...d.cases, ...cases] }));
      toast(`Imported ${cases.length} cases from CSV.`);
    });
  };
  return (
    <div>
      <div className="page-head">
        <div><p className="eyebrow">Datasets</p><h1>Awkward cases <em>welcome.</em></h1></div>
        <button className="btn ember small" onClick={() => setCreating(true)}>+ New dataset</button>
      </div>
      <p className="page-sub">Each dataset is bound to a prompt. Columns are the prompt&apos;s variables plus what a good
        answer must contain. Import your own cases as CSV — headers become variable names.</p>
      <div className="chip-row" style={{ marginBottom: 24 }}>
        {datasets.map((d) => (
          <button key={d.id} className={`chip ${d.id === ds.id ? "on" : ""}`} onClick={() => setSel(d.id)}>
            {d.name} · {d.cases.length}
          </button>
        ))}
      </div>
      <section className="panel">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
          <div>
            <h2>{ds.name}</h2>
            <p className="panel-sub">Bound to <b>{prompt?.name}</b> · {ds.cases.length} cases</p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label className="btn ghost small" style={{ cursor: "pointer" }}>Import CSV
              <input type="file" accept=".csv" hidden onChange={(e) => e.target.files?.[0] && importCSV(e.target.files[0])} /></label>
            <button className="btn ghost small" onClick={exportCSV}>Export CSV</button>
            <button className="btn small" onClick={() => setEditing({ id: uid("c"), vars: Object.fromEntries(varNames.map((v) => [v, ""])), expected: "" })}>+ Add case</button>
            <button className="btn ember small" onClick={() => go("evals")}>Run eval →</button>
          </div>
        </div>
        <div className="table-wrap"><table>
          <thead><tr>{varNames.map((v) => <th key={v}>{`{{${v}}}`}</th>)}<th>Expected</th><th></th></tr></thead>
          <tbody>
            {ds.cases.map((c) => (
              <tr key={c.id}>
                {varNames.map((v) => <td key={v} style={{ maxWidth: 280 }}>{c.vars[v]}</td>)}
                <td style={{ maxWidth: 260 }}><i>{c.expected}</i></td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="btn ghost small" onClick={() => setEditing({ ...c, vars: { ...c.vars } })}>Edit</button>{" "}
                  <button className="btn ghost small" onClick={() => deleteCase(c.id)} style={{ color: "var(--red)" }}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
      {editing && (
        <div className="modal-bg" onClick={() => setEditing(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{ds.cases.some((c) => c.id === editing.id) ? "Edit case" : "Add case"}</h2>
            {Object.keys(editing.vars).map((v) => (
              <div className="field" key={v}><label>{`{{${v}}}`}</label>
                <textarea rows={2} value={editing.vars[v]} onChange={(e) => setEditing({ ...editing, vars: { ...editing.vars, [v]: e.target.value } })} /></div>
            ))}
            <div className="field"><label>Expected — what a good answer contains</label>
              <textarea rows={2} value={editing.expected} onChange={(e) => setEditing({ ...editing, expected: e.target.value })}
                placeholder="e.g. tracking link + apology, no invented date" /></div>
            <div style={{ display: "flex", gap: 12 }}>
              <button className="btn ember" onClick={saveCase}>Save case</button>
              <button className="btn ghost" onClick={() => setEditing(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
      {creating && (
        <div className="modal-bg" onClick={() => setCreating(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>New dataset</h2>
            <div className="field"><label>Name</label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Refund edge cases — January" autoFocus /></div>
            <div className="field"><label>Bound prompt</label>
              <select value={form.promptId} onChange={(e) => setForm({ ...form, promptId: e.target.value })}>
                {prompts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select></div>
            <div style={{ display: "flex", gap: 12 }}>
              <button className="btn ember" disabled={!form.name.trim()} onClick={() => {
                const p = prompts.find((x) => x.id === form.promptId)!;
                const vars = varsOf(p.versions.find((v) => v.v === p.active)?.body ?? "");
                const d: Dataset = { id: uid("d"), name: form.name.trim(), promptId: form.promptId, cases: [{ id: uid("c"), vars: Object.fromEntries(vars.map((v) => [v, ""])), expected: "" }] };
                setDatasets((prev) => [...prev, d]); setSel(d.id); setCreating(false); toast("Dataset created — add your awkward cases.");
              }}>Create dataset</button>
              <button className="btn ghost" onClick={() => setCreating(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= evals ================= */
function Evals({ prompts, datasets, runs, setRuns, complete, addTrace, toast, defaultModel }: {
  prompts: Prompt[]; datasets: Dataset[]; runs: EvalRun[];
  setRuns: React.Dispatch<React.SetStateAction<EvalRun[]>>;
  complete: (p: Prompt, v: number, vars: Record<string, string>, m: string, t: number, tp: number, mt: number, e?: Engine) =>
    Promise<{ output: string; latencyMs: number; tin: number; tout: number; cost: number; live: boolean; rendered: string; engine: Engine; note: string; model: string }>;
  addTrace: (t: Omit<Trace, "id" | "at">) => void; toast: (m: string, u?: () => void) => void; defaultModel: string;
}) {
  const [promptId, setPromptId] = useState(prompts[0].id);
  const prompt = prompts.find((p) => p.id === promptId) ?? prompts[0];
  const bound = datasets.filter((d) => d.promptId === promptId);
  const [datasetId, setDatasetId] = useState(bound[0]?.id ?? datasets[0]?.id);
  const [version, setVersion] = useState(prompt.active);
  const [versionB, setVersionB] = useState(Math.max(1, prompt.active - 1));
  const [model, setModel] = useState(defaultModel);
  const [compare, setCompare] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [viewRun, setViewRun] = useState<EvalRun | null>(null);
  const [pair, setPair] = useState<{ a: EvalRun; b: EvalRun } | null>(null);
  const [openCase, setOpenCase] = useState<string | null>(null);
  const [engine, setEngine] = useState<Engine>("free");

  const pickPrompt = (id: string) => {
    setPromptId(id);
    const p = prompts.find((x) => x.id === id)!;
    setVersion(p.active); setVersionB(Math.max(1, p.active - 1));
    const b = datasets.filter((d) => d.promptId === id);
    if (b.length) setDatasetId(b[0].id);
    setPair(null);
  };
  const execute = async (v: number, label: string): Promise<EvalRun> => {
    const ds = datasets.find((d) => d.id === datasetId) ?? bound[0] ?? datasets[0];
    const results: EvalRun["results"] = [];
    for (let i = 0; i < ds.cases.length; i++) {
      setProgress({ done: i, total: ds.cases.length, label: `${label} · case ${i + 1}/${ds.cases.length} · ${engine === "free" ? "live free AI (throttled)" : engine}` });
      if (engine === "free" && i > 0) await sleep(1500); // respect free-tier rate limit
      const c = ds.cases[i];
      try {
        const r = await complete(prompt, v, c.vars, model, 0.2, 0.95, 512, engine);
        const s = scoreCase(prompt, v, c, r.output);
        results.push({ caseId: c.id, output: r.output, pass: s.pass, score: s.score, checks: s.checks, latencyMs: r.latencyMs, tokensIn: r.tin, tokensOut: r.tout, cost: r.cost, engine: r.engine });
        addTrace({
          promptName: prompt.name, version: v, model: r.model, engine: r.engine, status: r.latencyMs > 3000 ? "slow" : "ok",
          input: Object.values(c.vars).join(" · ").slice(0, 160), output: r.output,
          tokensIn: r.tin, tokensOut: r.tout, cost: r.cost, latencyMs: r.latencyMs, temp: 0.2, live: r.live,
        });
      } catch (e) {
        results.push({ caseId: c.id, output: `⚠ ${(e as Error).message}`, pass: false, score: 0, checks: [{ name: "live call", ok: false, detail: (e as Error).message }], latencyMs: 0, tokensIn: 0, tokensOut: 0, cost: 0 });
      }
    }
    const run: EvalRun = {
      id: uid("run"), promptId, version: v, datasetId: ds.id, model,
      at: new Date().toISOString().slice(0, 16).replace("T", " "), results,
      passRate: results.filter((r) => r.pass).length / Math.max(1, results.length),
      avgScore: results.reduce((a, r) => a + r.score, 0) / Math.max(1, results.length),
      avgLatency: Math.round(results.reduce((a, r) => a + r.latencyMs, 0) / Math.max(1, results.length)),
      totalCost: results.reduce((a, r) => a + r.cost, 0),
      engine: results.some((r) => r.engine === "free") ? "free" : results.some((r) => r.engine === "byok") ? "byok" : "demo",
      live: results.some((r) => r.engine !== "demo"),
    };
    setRuns((prev) => [...prev, run]);
    return run;
  };
  const runEval = async () => {
    setPair(null);
    const prev = [...runs].filter((r) => r.promptId === promptId).sort((a, b) => a.at.localeCompare(b.at)).pop();
    const run = await execute(version, `v${version}`);
    setProgress(null); setViewRun(run);
    if (prev && run.passRate < prev.passRate - 0.001)
      toast(`⚠ Regression: ${Math.round(prev.passRate * 100)}% → ${Math.round(run.passRate * 100)}% vs the previous run.`);
    else toast(`Eval done: ${Math.round(run.passRate * 100)}% pass on v${version} · engine ${run.engine} · ${fmtCost(run.totalCost)}.`);
  };
  const runCompare = async () => {
    const a = await execute(versionB, `v${versionB}`);
    const b = await execute(version, `v${version}`);
    setProgress(null); setPair({ a, b }); setViewRun(null);
    const winner = a.passRate === b.passRate ? "Dead heat" : b.passRate > a.passRate ? `v${version} wins` : `v${versionB} wins`;
    toast(`Head-to-head done: ${winner} (${Math.round(a.passRate * 100)}% vs ${Math.round(b.passRate * 100)}%).`);
  };
  const ds = datasets.find((d) => d.id === datasetId);
  const runCard = (run: EvalRun, title: string, winner: boolean) => (
    <div className="panel" style={{ marginBottom: 0, outline: winner ? "3px solid var(--sage)" : undefined }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div><h2>{title}</h2><p className="panel-sub">{run.engine === "free" ? "Live free AI · Pollinations · $0.00" : `${modelById(run.model).label} · ${run.engine ?? "demo"}`} · {run.at}</p></div>
        {winner && <span className="stamp green">Winner</span>}
      </div>
      <div style={{ display: "flex", gap: 24, alignItems: "center", flexWrap: "wrap" }}>
        <Gauge value={run.passRate} label="pass rate" />
        <div className="mono" style={{ fontSize: 13.5, lineHeight: 2 }}>
          avg score <b>{run.avgScore.toFixed(2)}</b><br />
          avg latency <b>{run.avgLatency} ms</b><br />
          total cost <b>{fmtCost(run.totalCost)}</b><br />
          cases <b>{run.results.filter((r) => r.pass).length}/{run.results.length} passed</b>
        </div>
      </div>
    </div>
  );
  const caseTable = (run: EvalRun) => (
    <div className="table-wrap"><table>
      <thead><tr><th>Case</th><th>Verdict</th><th>Engine</th><th>Score</th><th>Latency</th><th>Cost</th><th>Checks</th></tr></thead>
      <tbody>
        {run.results.map((r) => {
          const c = ds?.cases.find((x) => x.id === r.caseId) ?? datasets.flatMap((d) => d.cases).find((x) => x.id === r.caseId);
          const open = openCase === run.id + r.caseId;
          return [
            <tr key={r.caseId} className="rowlink" onClick={() => setOpenCase(open ? null : run.id + r.caseId)}>
              <td style={{ maxWidth: 300 }}>{Object.values(c?.vars ?? {}).join(" · ").slice(0, 110)}</td>
              <td><span className={`pill ${r.pass ? "ok" : "bad"}`}>{r.pass ? "PASS" : "FAIL"}</span></td>
              <td><span className={`pill ${r.engine === "free" ? "ok" : r.engine === "byok" ? "warn" : "bad"}`}>{r.engine === "free" ? "live free" : r.engine === "byok" ? "BYOK" : "demo"}</span></td>
              <td className="mono">{r.score.toFixed(2)}</td>
              <td className="mono">{r.latencyMs} ms</td>
              <td className="mono">{fmtCost(r.cost)}</td>
              <td className="mono" style={{ fontSize: 12 }}>{r.checks.filter((x) => x.ok).length}/{r.checks.length} {open ? "▾" : "▸"}</td>
            </tr>,
            open && (
              <tr key={r.caseId + "x"}><td colSpan={7} style={{ background: "var(--bone2)" }}>
                <p className="mono" style={{ fontSize: 12.5, marginBottom: 10 }}><b>Expected:</b> {c?.expected}</p>
                <div className="output-box" style={{ minHeight: 0, fontSize: 13 }}>{r.output}</div>
                <div style={{ marginTop: 12, display: "grid", gap: 6 }}>
                  {r.checks.map((ch) => (
                    <span key={ch.name} className="mono" style={{ fontSize: 12.5 }}>
                      <span className={`pill ${ch.ok ? "ok" : "bad"}`}>{ch.ok ? "✓" : "✗"}</span> {ch.name} — {ch.detail}
                    </span>
                  ))}
                </div>
              </td></tr>
            ),
          ];
        })}
      </tbody>
    </table></div>
  );
  return (
    <div>
      <div className="page-head">
        <div><p className="eyebrow">Eval runs</p><h1>Numbers. <em>Not vibes.</em></h1></div>
        <div className="chip-row">
          <button className={`chip ${!compare ? "on" : ""}`} onClick={() => setCompare(false)}>Single run</button>
          <button className={`chip ${compare ? "on" : ""}`} onClick={() => setCompare(true)}>Head-to-head</button>
        </div>
      </div>
      <p className="page-sub">Scorers run on the <b>actual outputs</b>: keyword coverage, similarity, hard rules
        (JSON validity, read-only SQL, tracking link, tone) and a coverage-based judge. Default engine is Live free AI —
        cases run one by one with throttling, each labelled free / BYOK / demo-fallback.</p>
      <section className="panel">
        <div className="grid4" style={{ gap: 16 }}>
          <div className="field" style={{ margin: 0 }}><label>Prompt</label>
            <select value={promptId} onChange={(e) => pickPrompt(e.target.value)}>
              {prompts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></div>
          <div className="field" style={{ margin: 0 }}><label>Dataset</label>
            <select value={datasetId} onChange={(e) => setDatasetId(e.target.value)}>
              {(bound.length ? bound : datasets).map((d) => <option key={d.id} value={d.id}>{d.name} ({d.cases.length})</option>)}
            </select></div>
          <div className="field" style={{ margin: 0 }}><label>{compare ? "Challenger version" : "Version"}</label>
            <select value={version} onChange={(e) => setVersion(+e.target.value)}>
              {prompt.versions.map((v) => <option key={v.v} value={v.v}>v{v.v}{v.v === prompt.active ? " (active)" : ""}</option>)}
            </select></div>
          {compare ? (
            <div className="field" style={{ margin: 0 }}><label>Defending version</label>
              <select value={versionB} onChange={(e) => setVersionB(+e.target.value)}>
                {prompt.versions.map((v) => <option key={v.v} value={v.v}>v{v.v}</option>)}
              </select></div>
          ) : (
            <div className="field" style={{ margin: 0 }}><label>Model</label>
              <select value={model} onChange={(e) => setModel(e.target.value)}>
                {MODELS.filter((m) => m.provider !== "Pollinations").map((m) => <option key={m.id} value={m.id}>{m.label} · {m.provider}</option>)}
              </select></div>
          )}
        </div>
        {compare && (
          <div className="field" style={{ marginTop: 16, maxWidth: 340 }}><label>Model (both sides)</label>
            <select value={model} onChange={(e) => setModel(e.target.value)}>
              {MODELS.filter((m) => m.provider !== "Pollinations").map((m) => <option key={m.id} value={m.id}>{m.label} · {m.provider}</option>)}
            </select></div>
        )}
        <div className="field" style={{ marginTop: 18 }}><label>Engine — every case is labelled with who actually answered</label>
          <div className="engine-row" role="radiogroup" aria-label="Eval engine">
            {([["free", "Live free AI", "Pollinations · sequential + throttled · $0.00"], ["byok", "My key (BYOK)", "real model, your key"], ["demo", "Demo engine", "offline · labelled demo"]] as [Engine, string, string][]).map(([id, label, sub]) => (
              <button key={id} type="button" role="radio" aria-checked={engine === id}
                className={`engine-card ${engine === id ? "on" : ""}`} onClick={() => setEngine(id)}>
                <b>{label}</b><small>{sub}</small>
              </button>
            ))}
          </div></div>
        <div style={{ display: "flex", gap: 14, alignItems: "center", marginTop: 20, flexWrap: "wrap" }}>
          <button className="btn ember" disabled={!!progress} onClick={compare ? runCompare : runEval}>
            {progress ? "Running…" : compare ? `⚔ v${versionB} vs v${version} — run both` : `▶ Run eval on v${version}`}
          </button>
          {progress && (
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <div className="meter"><i style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
              <p className="mono" style={{ fontSize: 12, marginTop: 6 }}>{progress.label}</p>
            </div>
          )}
        </div>
      </section>

      {pair && (
        <div style={{ marginBottom: 26 }}>
          <div className="vs-grid">
            {runCard(pair.a, `v${pair.a.version} — defending`, pair.a.passRate > pair.b.passRate)}
            <div className="vs-mid">vs</div>
            {runCard(pair.b, `v${pair.b.version} — challenger`, pair.b.passRate > pair.a.passRate)}
          </div>
          <section className="panel" style={{ marginTop: 26 }}>
            <h2>Case flips</h2>
            <p className="panel-sub">Where the two versions disagreed — the only rows that matter.</p>
            <div className="table-wrap"><table>
              <thead><tr><th>Case</th><th>v{pair.a.version}</th><th>v{pair.b.version}</th><th>Movement</th></tr></thead>
              <tbody>
                {pair.a.results.map((ra, i) => {
                  const rb = pair.b.results[i];
                  const c = ds?.cases.find((x) => x.id === ra.caseId);
                  const flip = ra.pass !== rb.pass;
                  return (
                    <tr key={ra.caseId} style={flip ? { background: "rgba(217,108,44,.1)" } : undefined}>
                      <td style={{ maxWidth: 340 }}>{Object.values(c?.vars ?? {}).join(" · ").slice(0, 100)}</td>
                      <td><span className={`pill ${ra.pass ? "ok" : "bad"}`}>{ra.pass ? "PASS" : "FAIL"} {ra.score.toFixed(2)}</span></td>
                      <td><span className={`pill ${rb.pass ? "ok" : "bad"}`}>{rb.pass ? "PASS" : "FAIL"} {rb.score.toFixed(2)}</span></td>
                      <td className="mono">{!flip ? "—" : rb.pass ? "▲ fixed" : "▼ broke"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
          </section>
        </div>
      )}
      {viewRun && !pair && (
        <div style={{ marginBottom: 26 }}>
          {runCard(viewRun, `${prompt.name} — v${viewRun.version}`, false)}
          <section className="panel" style={{ marginTop: 26 }}>
            <h2>Per-case results</h2>
            <p className="panel-sub">Click a row for the output and every scorer&apos;s verdict.</p>
            {caseTable(viewRun)}
          </section>
        </div>
      )}

      <section className="panel">
        <h2>Run history</h2>
        <p className="panel-sub">{runs.length} runs on record. Click one to inspect it.</p>
        <div className="table-wrap"><table>
          <thead><tr><th>Prompt</th><th>Version</th><th>Model</th><th>Pass</th><th>Score</th><th>Latency</th><th>Cost</th><th>When</th></tr></thead>
          <tbody>
            {[...runs].sort((a, b) => b.at.localeCompare(a.at)).map((r) => (
              <tr key={r.id} className="rowlink" onClick={() => { setViewRun(r); setPair(null); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                <td><b>{prompts.find((p) => p.id === r.promptId)?.name ?? r.promptId}</b></td>
                <td><span className="stamp">v{r.version}</span></td>
                <td className="mono" style={{ fontSize: 12.5 }}>{modelById(r.model).label}</td>
                <td><span className={`pill ${r.passRate >= 0.8 ? "ok" : r.passRate >= 0.5 ? "warn" : "bad"}`}>{Math.round(r.passRate * 100)}%</span></td>
                <td className="mono">{r.avgScore.toFixed(2)}</td>
                <td className="mono">{r.avgLatency} ms</td>
                <td className="mono">{fmtCost(r.totalCost)}</td>
                <td className="mono" style={{ fontSize: 12.5 }}>{r.at}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
    </div>
  );
}

/* ================= traces ================= */
function Traces({ traces, setTraces, toast }: {
  traces: Trace[]; setTraces: React.Dispatch<React.SetStateAction<Trace[]>>; toast: (m: string, u?: () => void) => void;
}) {
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [model, setModel] = useState("all");
  const [sel, setSel] = useState<Trace | null>(null);
  const shown = traces.filter((t) =>
    (status === "all" || t.status === status) &&
    (model === "all" || t.model === model) &&
    (t.promptName + t.input + t.output).toLowerCase().includes(q.toLowerCase()));
  const setFeedback = (id: string, fb: 1 | -1) => {
    setTraces((prev) => prev.map((t) => (t.id === id ? { ...t, feedback: t.feedback === fb ? undefined : fb } : t)));
    setSel((s) => (s && s.id === id ? { ...s, feedback: s.feedback === fb ? undefined : fb } : s));
    toast(fb === 1 ? "Marked as a good strike." : "Marked as a miss — feed it into a dataset.");
  };
  const wf = (t: Trace) => {
    const total = Math.max(t.latencyMs, 1);
    const queue = Math.round(total * 0.07), promptMs = Math.round(total * 0.18), post = Math.round(total * 0.05);
    const gen = total - queue - promptMs - post;
    return [
      { label: "queue", ms: queue, cls: "alt" }, { label: "prompt build", ms: promptMs, cls: "alt2" },
      { label: "generation", ms: gen, cls: "" }, { label: "post-process", ms: post, cls: "alt" },
    ];
  };
  return (
    <div>
      <div className="page-head">
        <div><p className="eyebrow">Traces explorer</p><h1>Every call <em>on record.</em></h1></div>
        <span className="mono" style={{ fontSize: 13 }}>{traces.length} traces · {fmtCost(traces.reduce((a, t) => a + t.cost, 0))} total</span>
      </div>
      <p className="page-sub">Playground and eval runs land here automatically. Click a trace for the timing waterfall.</p>
      <div className="toolbar">
        <div className="grow"><input className="search" placeholder="Search prompt, input or output…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search traces" /></div>
        <select className="inline" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="all">All statuses</option><option value="ok">ok</option><option value="slow">slow</option><option value="error">error</option>
        </select>
        <select className="inline" value={model} onChange={(e) => setModel(e.target.value)} aria-label="Filter by model">
          <option value="all">All models</option>
          {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </div>
      <section className="panel">
        {!shown.length && <div className="empty"><h3>No traces match</h3><p>Loosen the filters, or run something in the playground.</p></div>}
        <div className="table-wrap"><table>
          <thead><tr><th>When</th><th>Prompt</th><th>Model</th><th>Status</th><th>Tokens</th><th>Latency</th><th>Cost</th><th>Feedback</th></tr></thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.id} className="rowlink" onClick={() => setSel(t)}>
                <td className="mono" style={{ fontSize: 12.5, whiteSpace: "nowrap" }}>{t.at}</td>
                <td><b>{t.promptName}</b> <span className="stamp">v{t.version}</span>{t.engine === "free" ? <span className="pill ok" style={{ marginLeft: 6 }}>live free</span> : t.engine === "byok" || t.live ? <span className="pill warn" style={{ marginLeft: 6 }}>BYOK</span> : <span className="pill bad" style={{ marginLeft: 6 }}>demo</span>}
                  <div style={{ color: "var(--ink2)", fontSize: 13, maxWidth: 320 }}>{t.input.slice(0, 80)}</div></td>
                <td className="mono" style={{ fontSize: 12.5 }}>{modelById(t.model).label}</td>
                <td><span className={`pill ${t.status === "ok" ? "ok" : t.status === "slow" ? "warn" : "bad"}`}>{t.status}</span></td>
                <td className="mono">{t.tokensIn}→{t.tokensOut}</td>
                <td className="mono">{t.latencyMs} ms</td>
                <td className="mono">{fmtCost(t.cost)}</td>
                <td>{t.feedback === 1 ? "👍" : t.feedback === -1 ? "👎" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>
      {sel && (
        <>
          <div className="drawer-bg" onClick={() => setSel(null)} />
          <aside className="drawer" aria-label="Trace detail">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 14 }}>
              <div>
                <p className="eyebrow">Trace {sel.id}</p>
                <h2 style={{ fontFamily: "var(--serif)", fontSize: 27, marginTop: 6 }}>{sel.promptName} <span className="stamp">v{sel.version}</span></h2>
              </div>
              <button className="btn ghost small" onClick={() => setSel(null)}>Close ✕</button>
            </div>
            <div className="meta-strip" style={{ margin: "16px 0 22px" }}>
              <span>model <b>{modelById(sel.model).label}</b></span>
              <span>temp <b>{sel.temp}</b></span>
              <span>latency <b>{sel.latencyMs} ms</b></span>
              <span>cost <b>{fmtCost(sel.cost)}</b></span>
            </div>
            <h3 className="mono" style={{ fontSize: 12, letterSpacing: ".16em", textTransform: "uppercase", marginBottom: 10 }}>Timing waterfall</h3>
            <div className="waterfall">
              {wf(sel).map((s) => (
                <div className="wf-row" key={s.label}>
                  <span>{s.label}</span>
                  <span className="wf-bar"><i className={s.cls} style={{ width: `${Math.max(2, (s.ms / Math.max(sel.latencyMs, 1)) * 100)}%` }} /></span>
                  <span style={{ textAlign: "right" }}>{s.ms} ms</span>
                </div>
              ))}
            </div>
            <h3 className="mono" style={{ fontSize: 12, letterSpacing: ".16em", textTransform: "uppercase", margin: "24px 0 10px" }}>Input · {sel.tokensIn} tokens</h3>
            <div className="output-box" style={{ minHeight: 0, fontSize: 13 }}>{sel.input}</div>
            <h3 className="mono" style={{ fontSize: 12, letterSpacing: ".16em", textTransform: "uppercase", margin: "24px 0 10px" }}>Output · {sel.tokensOut} tokens</h3>
            <div className="output-box" style={{ minHeight: 0, fontSize: 13 }}>{sel.output}</div>
            <div style={{ display: "flex", gap: 12, marginTop: 26, flexWrap: "wrap" }}>
              <button className="btn small" onClick={() => setFeedback(sel.id, 1)}>{sel.feedback === 1 ? "👍 Good strike ✓" : "👍 Good strike"}</button>
              <button className="btn ghost small" onClick={() => setFeedback(sel.id, -1)}>{sel.feedback === -1 ? "👎 Miss ✓" : "👎 Miss"}</button>
              <button className="btn ghost small" style={{ color: "var(--red)" }} onClick={() => {
                const snapshot = traces;
                setTraces((prev) => prev.filter((t) => t.id !== sel.id)); setSel(null);
                toast("Trace deleted.", () => setTraces(snapshot));
              }}>Delete trace</button>
            </div>
          </aside>
        </>
      )}
    </div>
  );
}

/* ================= settings ================= */
function Settings({ keys, setKeys, defaultModel, setDefaultModel, toast, reset }: {
  keys: Keys; setKeys: React.Dispatch<React.SetStateAction<Keys>>;
  defaultModel: string; setDefaultModel: (m: string) => void;
  toast: (m: string, u?: () => void) => void; reset: () => void;
}) {
  const [draft, setDraft] = useState(keys);
  const providers: { id: keyof Keys; label: string; hint: string }[] = [
    { id: "groq", label: "Groq", hint: "Free tier at console.groq.com — Llama 3.3 70B + 8B Instant" },
    { id: "gemini", label: "Google Gemini", hint: "Free tier at aistudio.google.com — Gemini 2.0 Flash" },
    { id: "openai", label: "OpenAI", hint: "GPT-4o / GPT-4o mini" },
    { id: "anthropic", label: "Anthropic", hint: "Claude Haiku / Sonnet" },
  ];
  return (
    <div>
      <div className="page-head"><div><p className="eyebrow">Settings &amp; keys</p><h1>Free first. <em>Keys optional.</em></h1></div></div>
      <p className="page-sub">Keys live only in this browser&apos;s localStorage and are sent directly to the provider —
        never to our server. With a key saved, playground and evals call the real model and the badge flips to Live.</p>
      <section className="panel free-panel">
        <h2>Live free AI — no key, $0.00</h2>
        <p className="panel-sub">Playground and evals default to the Pollinations free endpoint
          (<span className="mono">text.pollinations.ai</span>). It is rate-limited, so eval cases run sequentially
          with throttling. If it is unavailable, runs fall back to the demo engine and are labelled demo — never passed off as live.</p>
        <FreeTest toast={toast} />
      </section>
      <div className="grid2">
        <section className="panel">
          <h2>Provider keys (BYOK)</h2>
          <p className="panel-sub">Groq and Gemini both have genuinely free tiers — start there.</p>
          {providers.map((p) => (
            <div className="field" key={p.id}>
              <label>{p.label} API key {keys[p.id] && <span className="pill ok" style={{ marginLeft: 8 }}>saved</span>}</label>
              <input type="password" value={draft[p.id]} onChange={(e) => setDraft({ ...draft, [p.id]: e.target.value })}
                placeholder={p.id === "groq" ? "gsk_…" : p.id === "openai" ? "sk-…" : p.id === "anthropic" ? "sk-ant-…" : "AIza…"}
                autoComplete="off" />
              <p style={{ fontSize: 13, color: "var(--ink2)", marginTop: 6 }}>{p.hint}</p>
            </div>
          ))}
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button className="btn ember" onClick={() => { setKeys(draft); toast("Keys saved locally. Live mode armed where keys exist."); }}>Save keys</button>
            <button className="btn ghost" onClick={() => { const empty = { groq: "", gemini: "", openai: "", anthropic: "" }; setDraft(empty); setKeys(empty); toast("Keys cleared — back to the demo engine."); }}>Clear all</button>
          </div>
        </section>
        <div>
          <section className="panel">
            <h2>Defaults</h2>
            <div className="field"><label>Default model</label>
              <select value={defaultModel} onChange={(e) => { setDefaultModel(e.target.value); toast("Default model updated."); }}>
                {MODELS.filter((m) => m.provider !== "Pollinations").map((m) => <option key={m.id} value={m.id}>{m.label} · {m.provider} · ${m.inPer1M}/${m.outPer1M} per 1M tokens</option>)}
              </select></div>
            <div className="table-wrap"><table>
              <thead><tr><th>Model</th><th>Provider</th><th>Context</th><th>In /1M</th><th>Out /1M</th></tr></thead>
              <tbody>{MODELS.map((m) => (
                <tr key={m.id}><td><b>{m.label}</b></td><td>{m.provider}</td><td className="mono">{m.ctx}</td>
                  <td className="mono">${m.inPer1M}</td><td className="mono">${m.outPer1M}</td></tr>
              ))}</tbody>
            </table></div>
          </section>
          <section className="panel">
            <h2>Workshop housekeeping</h2>
            <p className="panel-sub">Your edits, runs and traces persist in this browser. Reset returns to the original seed.</p>
            <button className="btn ghost" onClick={reset}>Reset demo data</button>
          </section>
        </div>
      </div>
    </div>
  );
}


function FreeTest({ toast }: { toast: (m: string, u?: () => void) => void }) {
  const [state, setState] = useState<"idle" | "busy" | "ok" | "fail">("idle");
  const [msg, setMsg] = useState("");
  const test = async () => {
    setState("busy"); setMsg("Calling the free endpoint…");
    const t0 = performance.now();
    try {
      const out = await freeCall("Reply with exactly: FORGE OK", 30000);
      setState("ok"); setMsg(`Free engine answered in ${Math.round(performance.now() - t0)} ms: “${out.slice(0, 80)}”`);
      toast("Live free AI is answering.");
    } catch (e) {
      setState("fail");
      setMsg(`Free engine unavailable right now (${(e as Error).message}). Runs will use the labelled demo fallback until it recovers.`);
    }
  };
  return (
    <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
      <button className="btn ember small" onClick={test} disabled={state === "busy"}>
        {state === "busy" ? "Testing…" : "Test free engine"}
      </button>
      {msg && <p className="mono" style={{ fontSize: 12.5, flex: "1 1 280px", minWidth: 0 }} role="status">{msg}</p>}
    </div>
  );
}
