import { NextResponse } from "next/server";
import { redirectTo } from "@/lib/api";
import { cleanPath, cleanPrefix, listDir, resolveShare, signedGet } from "@/lib/r2";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const share = await resolveShare(token);
  if (!share) return new NextResponse("Tautan tidak ditemukan", { status: 404 });

  const url = new URL(req.url);
  const dl = url.searchParams.get("dl") === "1";

  if (!share.folder) {
    return redirectTo(await signedGet(share.key, { download: dl }));
  }

  const raw = url.searchParams.get("f") ?? "";
  if (!raw && url.searchParams.get("list") === "1") {
    let rel = "";
    try {
      rel = cleanPath(url.searchParams.get("p") ?? "");
    } catch {
      return new NextResponse("Path tidak valid", { status: 400 });
    }
    const base = cleanPrefix(share.key);
    const target = `${base}${rel ? `${rel}/` : ""}`;
    return NextResponse.json(await listDir(target));
  }
  if (!raw) return new NextResponse("File tidak ditemukan", { status: 404 });

  let rel: string;
  let base: string;
  try {
    rel = cleanPath(raw);
    base = cleanPrefix(share.key);
  } catch {
    return new NextResponse("Path tidak valid", { status: 400 });
  }

  if (!rel || !base) return new NextResponse("File tidak ditemukan", { status: 404 });

  const target = `${base}${rel}`;
  if (!target.startsWith(base)) return new NextResponse("Path tidak valid", { status: 400 });

  return redirectTo(await signedGet(target, { download: dl }));
}
