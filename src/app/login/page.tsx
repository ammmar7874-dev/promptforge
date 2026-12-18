"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("demo@promptforge.app");
  const [password, setPassword] = useState("demo1234");
  const [err, setErr] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (email.trim().toLowerCase() === "demo@promptforge.app" && password === "demo1234") {
      localStorage.setItem("pf-session", "1");
      router.push("/app");
    } else setErr("Those credentials don't match the demo bench. Use the demo login below.");
  };
  return (
    <div className="login-wrap">
      <aside className="login-side">
        <img className="bg" src="https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=1200&q=70" alt="" />
        <Link href="/" className="logo"><img src="/logo.png" alt="PromptForge anvil logo" width={44} height={44} /><span>Prompt<em>Forge</em></span></Link>
        <div>
          <p className="eyebrow" style={{ color: "#ffd9d4" }}>Poster № 01 — the studio door</p>
          <h1>Prompt.<br/>Forge.<br/><em>Prove.</em></h1>
          <p style={{ marginTop: 18, maxWidth: "32em", color: "#ffe9e5" }}>
            Inside: six seeded prompts with real version histories, datasets of awkward cases,
            evals on a live free model scored case by case, and a trace for every call.
          </p>
        </div>
        <p className="mono" style={{ fontSize: 12, letterSpacing: ".2em" }}>CREAM · BLACK INK · POSTER RED</p>
      </aside>
      <main className="login-form">
        <form className="login-card" onSubmit={submit}>
          <p className="eyebrow">Sign in</p>
          <h2>Back to the bench</h2>
          {err && <div className="err" role="alert">{err}</div>}
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </div>
          <button className="btn ember" style={{ width: "100%", justifyContent: "center" }} type="submit">Enter the workshop →</button>
          <div className="demo-hint">
            Demo login (prefilled):<br />
            demo@promptforge.app / demo1234<br />
            No keys needed — Live free AI is on by default ($0.00). BYOK optional.
          </div>
        </form>
      </main>
    </div>
  );
}
