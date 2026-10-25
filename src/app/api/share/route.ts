import { NextResponse } from "next/server";
import { handler } from "@/lib/api";
import { cleanKey, cleanPrefix, createShare, getShareToken, revokeShare } from "@/lib/r2";

export const dynamic = "force-dynamic";

function isFolderFlag(v: unknown) {
  return v === true || v === "1" || v === 1 || v === "true";
}

function normalizeTarget(key: unknown, folder: unknown) {
  const isFolder = isFolderFlag(folder);
  if (isFolder) {
    const prefix = cleanPrefix(String(key ?? ""));
    if (!prefix) throw new Error("Root folder tidak bisa dibagikan");
    return { key: prefix, folder: true as const };
  }
  return { key: cleanKey(String(key ?? "")), folder: false as const };
}

export const GET = handler(async (req) => {
  const url = new URL(req.url);
  const target = normalizeTarget(url.searchParams.get("key"), url.searchParams.get("folder"));
  return NextResponse.json({ token: await getShareToken(target.key) });
});

export const POST = handler(async (req) => {
  const body = await req.json();
  const target = normalizeTarget(body.key, body.folder);
  return NextResponse.json({ token: await createShare(target.key, target.folder) });
});

export const DELETE = handler(async (req) => {
  const body = await req.json();
  const target = normalizeTarget(body.key, body.folder);
  await revokeShare(target.key);
  return NextResponse.json({ ok: true });
});
