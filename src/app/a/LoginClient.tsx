"use client";

import { useState } from "react";
import Icon from "@/components/Icon";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const r = await fetch("/api/login", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }),
    });
    if (r.ok) { location.href = "/a"; return; }
    const d = await r.json().catch(() => ({}));
    setErr(d.error || "Gagal masuk");
    setBusy(false);
  }

  return (
    <main className="center">
      <form className="box" onSubmit={submit}>
        <div className="brand"><Icon n="cloud" size={32} /><span>KuhCloud</span></div>
        <p className="muted">Masuk sebagai admin untuk mengelola file.</p>
        <input className="field" type="password" placeholder="Password admin" autoFocus value={pw}
          onChange={(e) => setPw(e.target.value)} aria-label="Password admin" />
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn primary" disabled={busy || !pw}>{busy ? "Memeriksa…" : "Masuk"}</button>
      </form>
    </main>
  );
}
