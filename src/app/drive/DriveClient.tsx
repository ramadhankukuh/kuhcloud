"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon, { IconName } from "@/components/Icon";
import { formatDate, formatSize, Kind, kindOf } from "@/lib/util";

type Folder = { name: string; prefix: string };
type Item = { key: string; name: string; size: number; modified: string; thumb?: string };
type Target = { key: string; name: string; folder?: boolean };
type Up = { id: number; name: string; pct: number; err?: string };
type ShareState = { target: Target; url: string | null; busy: boolean };
type StorageState = { used: number; limit: number; remaining: number };

const KIND_ICON: Record<Kind, IconName> = {
  image: "image", video: "video", audio: "music", pdf: "file", archive: "archive", other: "file",
};
const dl = (key: string) => `/api/download?key=${encodeURIComponent(key)}&dl=1`;

async function api(path: string, method = "GET", body?: unknown) {
  const r = await fetch(path, {
    method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) { location.href = "/login"; throw new Error("Belum login"); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Terjadi kesalahan");
  return d;
}

function putFile(file: File, url: string, onPct: (n: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", url);
    x.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    x.upload.onprogress = (e) => e.lengthComputable && onPct(Math.round((e.loaded / e.total) * 100));
    x.onload = () => (x.status < 300 ? resolve() : reject(new Error(`Ditolak R2 (${x.status}). Cek CORS bucket.`)));
    x.onerror = () => reject(new Error("Gagal terhubung ke R2. Cek CORS bucket."));
    x.send(file);
  });
}

export default function DriveClient() {
  const [prefix, setPrefix] = useState("");
  const [folders, setFolders] = useState<Folder[]>([]);
  const [files, setFiles] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [q, setQ] = useState("");
  const [ups, setUps] = useState<Up[]>([]);
  const [menu, setMenu] = useState(false);
  const [preview, setPreview] = useState<Item | null>(null);
  const [share, setShare] = useState<ShareState | null>(null);
  const [toast, setToast] = useState("");
  const [drag, setDrag] = useState(false);
  const [storage, setStorage] = useState<StorageState | null>(null);
  const pick = useRef<HTMLInputElement>(null);
  const uid = useRef(0);

  const say = useCallback((m: string) => { setToast(m); setTimeout(() => setToast(""), 3200); }, []);
  const fail = useCallback((e: unknown) => say((e as Error).message), [say]);

  const load = useCallback(async (p: string) => {
    setLoading(true);
    try {
      const d = await api(`/api/files?p=${encodeURIComponent(p)}`);
      setFolders(d.folders); setFiles(d.files);
    } catch (e) { fail(e); } finally { setLoading(false); }
  }, [fail]);

  // folder aktif disimpan di hash URL supaya tombol back & refresh tetap jalan
  useEffect(() => {
    const read = () => {
      const h = decodeURIComponent(location.hash.slice(1));
      setPrefix(h ? h.replace(/\/?$/, "/") : "");
    };
    read();
    addEventListener("hashchange", read);
    try { if (localStorage.getItem("view") === "list") setView("list"); } catch {}
    return () => removeEventListener("hashchange", read);
  }, []);
  useEffect(() => { load(prefix); }, [prefix, load]);
  useEffect(() => {
    api("/api/storage").then(setStorage).catch(fail);
  }, [fail]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") { setPreview(null); setShare(null); setMenu(false); } };
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);

  const go = (p: string) => { location.hash = encodeURIComponent(p.replace(/\/$/, "")); setQ(""); };
  const changeView = (v: "grid" | "list") => { setView(v); try { localStorage.setItem("view", v); } catch {} };

  const upload = async (list: FileList | File[]) => {
    const batch = Array.from(list);
    const p = prefix;
    for (const f of batch) {
      const id = ++uid.current;
      const patch = (x: Partial<Up>) => setUps((u) => u.map((i) => (i.id === id ? { ...i, ...x } : i)));
      setUps((u) => [...u, { id, name: f.name, pct: 0 }]);
      try {
        const { url } = await api("/api/upload", "POST", { prefix: p, name: f.name, type: f.type || "application/octet-stream" });
        await putFile(f, url, (pct) => patch({ pct }));
        patch({ pct: 100 });
      } catch (e) { patch({ err: (e as Error).message }); }
    }
    load(p);
  };

  const newFolder = async () => {
    setMenu(false);
    const name = prompt("Nama folder baru");
    if (!name?.trim()) return;
    try { await api("/api/folder", "POST", { prefix, name: name.trim() }); load(prefix); } catch (e) { fail(e); }
  };

  const del = async (key: string, name: string, folder = false) => {
    if (!confirm(`Hapus ${folder ? "folder" : "file"} "${name}"${folder ? " beserta isinya" : ""}?`)) return;
    try { await api("/api/delete", "POST", { key, folder }); say("Dihapus"); load(prefix); } catch (e) { fail(e); }
  };

  const openShare = async (target: Target) => {
    setShare({ target, url: null, busy: true });
    try {
      const d = await api(`/api/share?key=${encodeURIComponent(target.key)}&folder=${target.folder ? "1" : "0"}`);
      setShare({ target, url: d.token ? `${location.origin}/s/${d.token}` : null, busy: false });
    } catch (e) { setShare(null); fail(e); }
  };
  const makeShare = async () => {
    if (!share) return;
    setShare({ ...share, busy: true });
    try {
      const d = await api("/api/share", "POST", { key: share.target.key, folder: !!share.target.folder });
      setShare({ ...share, url: `${location.origin}/s/${d.token}`, busy: false });
    } catch (e) { setShare({ ...share, busy: false }); fail(e); }
  };
  const stopShare = async () => {
    if (!share) return;
    setShare({ ...share, busy: true });
    try { await api("/api/share", "DELETE", { key: share.target.key, folder: !!share.target.folder }); setShare({ ...share, url: null, busy: false }); say("Berbagi dihentikan"); }
    catch (e) { setShare({ ...share, busy: false }); fail(e); }
  };
  const copy = async (u: string) => {
    try { await navigator.clipboard.writeText(u); say("Tautan disalin"); } catch { say("Salin manual dari kolom tautan"); }
  };
  const logout = async () => { await fetch("/api/logout", { method: "POST" }); location.href = "/login"; };

  const open = (f: Item) => {
    if (["image", "video", "audio", "pdf"].includes(kindOf(f.name))) setPreview(f);
    else location.href = dl(f.key);
  };
  const onKey = (fn: () => void) => (e: React.KeyboardEvent) => { if (e.key === "Enter") fn(); };

  const qq = q.trim().toLowerCase();
  const fo = useMemo(() => folders.filter((f) => f.name.toLowerCase().includes(qq)), [folders, qq]);
  const fi = useMemo(() => files.filter((f) => f.name.toLowerCase().includes(qq)), [files, qq]);
  const parts = prefix.split("/").filter(Boolean);
  const isEmpty = !loading && fo.length === 0 && fi.length === 0;

  const acts = (f: Item) => (
    <div className="acts" onClick={(e) => e.stopPropagation()}>
      <button title="Bagikan" aria-label="Bagikan" onClick={() => openShare({ key: f.key, name: f.name })}><Icon n="link" size={18} /></button>
      <a title="Unduh" aria-label="Unduh" href={dl(f.key)}><Icon n="download" size={18} /></a>
      <button title="Hapus" aria-label="Hapus" onClick={() => del(f.key, f.name)}><Icon n="trash" size={18} /></button>
    </div>
  );
  const folderActs = (f: Folder) => (
    <div className="acts" onClick={(e) => e.stopPropagation()}>
      <button title="Bagikan folder" aria-label="Bagikan folder" onClick={() => openShare({ key: f.prefix, name: f.name, folder: true })}><Icon n="link" size={18} /></button>
      <button title="Hapus folder" aria-label="Hapus folder" onClick={() => del(f.prefix, f.name, true)}><Icon n="trash" size={18} /></button>
    </div>
  );

  return (
    <div className="app">
      <aside className="side">
        <div className="brand"><Icon n="cloud" size={28} /><span>KuhCloud</span></div>
        <div className="newwrap">
          <button className="new" onClick={() => setMenu(!menu)} aria-expanded={menu}><Icon n="plus" size={22} /> Baru</button>
          {menu && <>
            <div className="catch" onClick={() => setMenu(false)} />
            <div className="menu">
              <button onClick={newFolder}><Icon n="folderPlus" /> Folder baru</button>
              <button onClick={() => { setMenu(false); pick.current?.click(); }}><Icon n="upload" /> Upload file</button>
            </div>
          </>}
        </div>
        <nav className="nav"><button className="on" onClick={() => go("")}><Icon n="hdd" /> Drive saya</button></nav>
      </aside>

      <div className="content">
        <header className="head">
          <div className="search">
            <Icon n="search" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari di folder ini" aria-label="Cari di folder ini" />
          </div>
          <button className="icon-btn" title="Keluar" aria-label="Keluar" onClick={logout}><Icon n="logout" /></button>
        </header>
        {storage && <div className="storage-info" role="status">Penyimpanan: {formatSize(storage.used)} terpakai dari {formatSize(storage.limit)} · Sisa {formatSize(storage.remaining)}</div>}

        <main className="panel"
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) upload(e.dataTransfer.files); }}>
          {drag && <div className="drop">Lepas file untuk upload ke folder ini</div>}

          <div className="bar-top">
            <div className="crumbs">
              <button className={parts.length ? "" : "cur"} onClick={() => go("")}>Drive saya</button>
              {parts.map((p, i) => (
                <span key={i} style={{ display: "contents" }}>
                  <Icon n="chevron" size={18} />
                  <button className={i === parts.length - 1 ? "cur" : ""} onClick={() => go(parts.slice(0, i + 1).join("/"))}>{p}</button>
                </span>
              ))}
            </div>
            <div className="toggle">
              <button className={view === "list" ? "on" : ""} title="Daftar" aria-label="Tampilan daftar" onClick={() => changeView("list")}><Icon n="list" size={18} /></button>
              <button className={view === "grid" ? "on" : ""} title="Kisi" aria-label="Tampilan kisi" onClick={() => changeView("grid")}><Icon n="grid" size={18} /></button>
            </div>
          </div>

          {loading && fo.length + fi.length === 0 && <div className="empty">Memuat…</div>}
          {isEmpty && (
            <div className="empty">
              <Icon n="upload" size={40} />
              <b>{qq ? "Tidak ada hasil" : "Folder ini masih kosong"}</b>
              <span>{qq ? "Coba kata kunci lain." : "Seret file ke sini, atau klik Baru untuk upload."}</span>
            </div>
          )}

          {fo.length > 0 && (
            <>
              {view === "grid" && <div className="label">Folder</div>}
              {view === "grid" ? (
                <div className="chips">
                  {fo.map((f) => (
                    <div key={f.prefix} className="chip" role="button" tabIndex={0} onClick={() => go(f.prefix)} onKeyDown={onKey(() => go(f.prefix))}>
                      <span className="k-folder"><Icon n="folder" /></span>
                      <span className="nm">{f.name}</span>
                      {folderActs(f)}
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <div className="row hd"><span>Nama</span><span className="dt">Diubah</span><span className="sz">Ukuran</span><span /></div>
                  {fo.map((f) => (
                    <div key={f.prefix} className="row" role="button" tabIndex={0} onClick={() => go(f.prefix)} onKeyDown={onKey(() => go(f.prefix))}>
                      <div className="nm"><span className="k-folder"><Icon n="folder" /></span><span>{f.name}</span></div>
                      <span className="dt muted">—</span><span className="sz muted">—</span>
                      {folderActs(f)}
                    </div>
                  ))}
                </>
              )}
            </>
          )}

          {fi.length > 0 && view === "grid" && (
            <>
              <div className="label">File</div>
              <div className="grid">
                {fi.map((f) => {
                  const k = kindOf(f.name);
                  return (
                    <div key={f.key} className="card" role="button" tabIndex={0} onClick={() => open(f)} onKeyDown={onKey(() => open(f))}>
                      <div className="thumb">
                        {f.thumb ? <img src={f.thumb} alt="" loading="lazy" /> : <span className={`k-${k}`}><Icon n={KIND_ICON[k]} size={48} /></span>}
                      </div>
                      <div className="cap"><span className={`k-${k}`}><Icon n={KIND_ICON[k]} size={18} /></span><span className="nm" title={f.name}>{f.name}</span></div>
                      {acts(f)}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {fi.length > 0 && view === "list" && fi.map((f) => {
            const k = kindOf(f.name);
            return (
              <div key={f.key} className="row" role="button" tabIndex={0} onClick={() => open(f)} onKeyDown={onKey(() => open(f))}>
                <div className="nm"><span className={`k-${k}`}><Icon n={KIND_ICON[k]} /></span><span title={f.name}>{f.name}</span></div>
                <span className="dt muted">{formatDate(f.modified)}</span>
                <span className="sz muted">{formatSize(f.size)}</span>
                {acts(f)}
              </div>
            );
          })}
        </main>
      </div>

      <input ref={pick} type="file" multiple hidden onChange={(e) => { if (e.target.files) upload(e.target.files); e.target.value = ""; }} />

      {share && (
        <div className="scrim" onClick={() => setShare(null)}>
          <div className="dlg" role="dialog" aria-label="Bagikan" onClick={(e) => e.stopPropagation()}>
            <div className="dlg-h"><h1>Bagikan “{share.target.name}”</h1><button className="icon-btn" aria-label="Tutup" onClick={() => setShare(null)}><Icon n="x" /></button></div>
            {share.url ? (
              <>
                <p className="muted" style={{ margin: 0 }}>Siapa pun yang punya tautan ini bisa melihat dan mengunduh {share.target.folder ? "isi folder ini" : "file"}.</p>
                <div className="linkrow">
                  <input className="field" readOnly value={share.url} onFocus={(e) => e.target.select()} aria-label="Tautan berbagi" />
                  <button className="btn primary" onClick={() => copy(share.url!)}>Salin</button>
                </div>
                <button className="btn danger" disabled={share.busy} onClick={stopShare}>Hentikan berbagi</button>
              </>
            ) : (
              <>
                <p className="muted" style={{ margin: 0 }}>{share.target.folder ? "Folder ini hanya bisa dibuka admin. Buat tautan agar orang lain bisa mengakses isinya." : "File ini hanya bisa dibuka admin. Buat tautan agar orang lain bisa mengaksesnya."}</p>
                <button className="btn primary" disabled={share.busy} onClick={makeShare}>{share.busy ? "Memuat…" : "Buat tautan"}</button>
              </>
            )}
          </div>
        </div>
      )}

      {preview && (() => {
        const k = kindOf(preview.name);
        const src = `/api/download?key=${encodeURIComponent(preview.key)}`;
        return (
          <div className="scrim pvw" onClick={() => setPreview(null)}>
            <div className="pvbar" onClick={(e) => e.stopPropagation()}>
              <span>{preview.name}</span>
              <div style={{ display: "flex" }}>
                <button aria-label="Bagikan" title="Bagikan" onClick={() => { const f = preview; setPreview(null); openShare({ key: f.key, name: f.name }); }}><Icon n="link" /></button>
                <a aria-label="Unduh" title="Unduh" href={dl(preview.key)}><Icon n="download" /></a>
                <button aria-label="Tutup" title="Tutup" onClick={() => setPreview(null)}><Icon n="x" /></button>
              </div>
            </div>
            <div className="pvbody" onClick={(e) => e.stopPropagation()}>
              {k === "image" && <img src={src} alt={preview.name} />}
              {k === "video" && <video src={src} controls autoPlay />}
              {k === "audio" && <audio src={src} controls autoPlay />}
              {k === "pdf" && <iframe src={src} title={preview.name} />}
            </div>
          </div>
        );
      })()}

      {ups.length > 0 && (
        <div className="ups">
          <div className="ups-h">
            <span>{ups.every((u) => u.pct === 100 || u.err) ? "Upload selesai" : "Mengunggah…"}</span>
            <button className="icon-btn" aria-label="Tutup daftar upload" onClick={() => setUps([])}><Icon n="x" size={18} /></button>
          </div>
          {ups.map((u) => (
            <div className="up" key={u.id}>
              <b title={u.name}>{u.name}</b>
              {u.err ? <span className="err">{u.err}</span> : <div className="bar"><i style={{ width: `${u.pct}%` }} /></div>}
            </div>
          ))}
        </div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}
