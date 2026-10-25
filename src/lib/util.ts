export type Kind = "image" | "video" | "audio" | "pdf" | "archive" | "other";

const EXT: Record<Exclude<Kind, "other">, string[]> = {
  image: ["jpg", "jpeg", "png", "gif", "webp", "svg", "avif", "bmp"],
  video: ["mp4", "webm", "mov", "m4v", "mkv"],
  audio: ["mp3", "wav", "ogg", "m4a", "flac"],
  pdf: ["pdf"],
  archive: ["zip", "rar", "7z", "tar", "gz"],
};

export function kindOf(name: string): Kind {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  for (const k of Object.keys(EXT) as Exclude<Kind, "other">[]) if (EXT[k].includes(ext)) return k;
  return "other";
}

export function formatSize(n: number) {
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB", "TB"];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n < 10 ? 1 : 0)} ${u[i]}`;
}

export function formatDate(s: string) {
  return new Date(s).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}
