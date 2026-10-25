import { NextResponse } from "next/server";
import { handler } from "@/lib/api";
import { cleanPrefix, safeName, signedPut } from "@/lib/r2";

// Browser upload langsung ke R2 lewat presigned URL (tanpa batas ukuran server)
export const POST = handler(async (req) => {
  const { prefix, name, type } = await req.json();
  const key = cleanPrefix(prefix || "") + safeName(String(name));
  const url = await signedPut(key, String(type || "application/octet-stream"));
  return NextResponse.json({ url, key });
});
