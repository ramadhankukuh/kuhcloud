import { NextResponse } from "next/server";
import { handler } from "@/lib/api";
import { cleanKey, cleanPrefix, deleteFile, deleteFolder } from "@/lib/r2";

export const POST = handler(async (req) => {
  const { key, folder } = await req.json();
  if (folder) await deleteFolder(cleanPrefix(String(key)));
  else await deleteFile(cleanKey(String(key)));
  return NextResponse.json({ ok: true });
});
