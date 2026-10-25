import Icon from "@/components/Icon";
import { cleanPrefix, headObject, resolveShare } from "@/lib/r2";
import { formatDate, formatSize, kindOf } from "@/lib/util";
import PublicDriveClient from "./PublicDriveClient";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ token: string }>;
  searchParams?: Promise<{ p?: string }>;
};

export default async function SharedFile({ params, searchParams }: Props) {
  const { token } = await params;
  const share = await resolveShare(token);

  if (!share) {
    return (
      <main className="center">
        <div className="box">
          <h1>Tautan tidak tersedia</h1>
          <p className="muted">File ini sudah dihapus atau pemiliknya menghentikan berbagi.</p>
        </div>
      </main>
    );
  }

  if (!share.folder) {
    const meta = await headObject(share.key);
    if (!meta) {
      return (
        <main className="center">
          <div className="box">
            <h1>Tautan tidak tersedia</h1>
            <p className="muted">File ini sudah dihapus atau pemiliknya menghentikan berbagi.</p>
          </div>
        </main>
      );
    }

    const name = share.key.split("/").pop()!;
    const kind = kindOf(name);
    const src = `/api/s/${token}`;

    return (
      <main className="center">
        <div className="box wide">
          <div className="pubhead">
            <div className="pubname">
              <Icon n={kind === "image" ? "image" : kind === "video" ? "video" : kind === "audio" ? "music" : "file"} size={26} />
              <div>
                <h1>{name}</h1>
                <span className="muted">{formatSize(meta.size)} · {formatDate(meta.modified)}</span>
              </div>
            </div>
            <a className="btn primary" href={`${src}?dl=1`}><Icon n="download" size={18} /> Unduh</a>
          </div>
          {kind === "image" && <img className="pubview" src={src} alt={name} />}
          {kind === "video" && <video className="pubview" src={src} controls />}
          {kind === "audio" && <audio className="pubaudio" src={src} controls />}
          {kind === "pdf" && <iframe className="pubview pdf" src={src} title={name} />}
        </div>
      </main>
    );
  }

  let basePrefix = "";
  try {
    basePrefix = cleanPrefix(share.key);
  } catch {
    basePrefix = "";
  }

  if (!basePrefix) {
    return (
      <main className="center">
        <div className="box">
          <h1>Tautan tidak tersedia</h1>
          <p className="muted">Folder ini sudah dihapus atau pemiliknya menghentikan berbagi.</p>
        </div>
      </main>
    );
  }

  const rootName = basePrefix.slice(0, -1).split("/").pop() || "Folder";
  return <PublicDriveClient token={token} rootName={rootName} />;
}
