"use client";

import { useCallback, useEffect, useState } from "react";
import Icon from "@/components/Icon";
import { kindOf, Kind } from "@/lib/util";

type Folder = { name: string; prefix: string };
type FileItem = { key: string; name: string; size: number; modified: string };
type Listing = { folders: Folder[]; files: FileItem[] };

const icons: Record<Kind, "image" | "video" | "music" | "file" | "archive"> = {
  image: "image", video: "video", audio: "music", pdf: "file", archive: "archive", other: "file",
};

function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function VideoThumbnail({ src }: { src: string }) {
  const [duration, setDuration] = useState(0);
  return (
    <div className="video-thumb">
      <video src={src} muted playsInline preload="metadata" onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)} />
      <span className="video-play"><Icon n="play" size={24} /></span>
      {duration > 0 && <span className="video-duration">0:00 / {formatDuration(duration)}</span>}
    </div>
  );
}

function VideoPreview({ src, name }: { src: string; name: string }) {
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  return (
    <div className="video-preview">
      <video src={src} controls autoPlay playsInline onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)} aria-label={name} />
      <span className="video-time">{formatDuration(current)} / {formatDuration(duration)}</span>
    </div>
  );
}

function fileUrl(token: string, file: string, download = false) {
  return `/api/s/${token}?f=${encodeURIComponent(file)}${download ? "&dl=1" : ""}`;
}

export default function PublicDriveClient({ token, rootName }: { token: string; rootName: string }) {
  const [path, setPath] = useState("");
  const [listing, setListing] = useState<Listing>({ folders: [], files: [] });
  const [preview, setPreview] = useState<FileItem | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (next: string) => {
    setLoading(true);
    try {
      const response = await fetch(`/api/s/${token}?list=1&p=${encodeURIComponent(next)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Folder tidak dapat dimuat");
      setListing(await response.json());
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(path); }, [load, path]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") setPreview(null); };
    addEventListener("keydown", close);
    return () => removeEventListener("keydown", close);
  }, []);

  const visibleFolders = listing.folders;
  const visibleFiles = listing.files;
  const parts = path.split("/").filter(Boolean);
  const openFile = (file: FileItem) => {
    if (["image", "video", "audio", "pdf"].includes(kindOf(file.name))) setPreview(file);
    else location.href = fileUrl(token, relative(file.name), true);
  };
  const relative = (name: string) => path ? `${path}/${name}` : name;

  return (
    <div className="public-app">
      <header className="public-head">
        <div className="brand"><Icon n="cloud" size={32} /><span>KuhCloud</span></div>
      </header>
      <main className="panel public-panel">
        <div className="storage-alert" role="alert">Catatan Pengguna iOS (iPhone/iPad/Mac): File media akan diunduh ke aplikasi Files bawaan iOS terlebih dahulu. Untuk memindahkannya langsung ke Galeri Foto, buka daftar unduhan di Safari/Chrome, ketuk ikon Bagikan, lalu pilih opsi Simpan</div>
        <div className="bar-top">
          <div className="crumbs">
            <button className={parts.length ? "" : "cur"} onClick={() => setPath("")}>{rootName}</button>
            {parts.map((part, index) => (
              <span key={`${part}-${index}`} style={{ display: "contents" }}>
                <Icon n="chevron" size={18} />
                <button className={index === parts.length - 1 ? "cur" : ""} onClick={() => setPath(parts.slice(0, index + 1).join("/"))}>{part}</button>
              </span>
            ))}
          </div>
        </div>

        {loading && <div className="empty">Memuat…</div>}
        {!loading && !visibleFolders.length && !visibleFiles.length && <div className="empty"><Icon n="folder" size={40} /><b>Folder ini kosong</b></div>}

        {!loading && visibleFolders.length > 0 && (
          <>
            <div className="label">Folder</div>
            <div className="chips">
              {visibleFolders.map((folder) => <button key={folder.prefix} className="chip" onClick={() => setPath(relative(folder.name))}><span className="k-folder"><Icon n="folder" /></span><span className="nm">{folder.name}</span></button>)}
            </div>
          </>
        )}
        {!loading && visibleFiles.length > 0 && (
          <div className="grid">
            {visibleFiles.map((file) => {
              const kind = kindOf(file.name);
              return <div key={file.key} className="card" role="button" tabIndex={0} onClick={() => openFile(file)} onKeyDown={(e) => e.key === "Enter" && openFile(file)}>
                <div className="thumb">{kind === "image" ? <img src={fileUrl(token, relative(file.name))} alt="" /> : kind === "video" ? <VideoThumbnail src={fileUrl(token, relative(file.name))} /> : <span className={`k-${kind}`}><Icon n={icons[kind]} size={48} /></span>}</div>
                <div className="cap"><span className={`k-${kind}`}><Icon n={icons[kind]} size={18} /></span><span className="nm" title={file.name}>{file.name}</span><a className="icon-btn" href={fileUrl(token, relative(file.name), true)} title="Unduh" aria-label={`Unduh ${file.name}`} onClick={(e) => e.stopPropagation()}><Icon n="download" size={18} /></a></div>
              </div>;
            })}
          </div>
        )}
      </main>

      {preview && (() => {
        const kind = kindOf(preview.name);
        const currentIndex = visibleFiles.findIndex((file) => file.key === preview.key);
        const move = (direction: number) => {
          const next = visibleFiles[currentIndex + direction];
          if (next) setPreview(next);
        };
        const src = fileUrl(token, relative(preview.name));
        return <div className="scrim pvw" onClick={() => setPreview(null)}>
          <div className="pvbar" onClick={(e) => e.stopPropagation()}>
            <span>{preview.name}</span>
            <div className="preview-actions">
              <button title="Sebelumnya" aria-label="Sebelumnya" disabled={!visibleFiles[currentIndex - 1]} onClick={() => move(-1)}><Icon n="chevron" size={22} /></button>
              <button title="Berikutnya" aria-label="Berikutnya" disabled={!visibleFiles[currentIndex + 1]} onClick={() => move(1)}><Icon n="chevron" size={22} /></button>
              <a href={fileUrl(token, relative(preview.name), true)} title="Unduh" aria-label="Unduh"><Icon n="download" /></a>
              <button title="Tutup" aria-label="Tutup" onClick={() => setPreview(null)}><Icon n="x" /></button>
            </div>
          </div>
          <div className="pvbody" onClick={(e) => e.stopPropagation()}>
            {kind === "image" && <img src={src} alt={preview.name} />}
            {kind === "video" && <VideoPreview src={src} name={preview.name} />}
            {kind === "audio" && <audio src={src} controls autoPlay />}
            {kind === "pdf" && <iframe src={src} title={preview.name} />}
          </div>
        </div>;
      })()}
    </div>
  );
}
