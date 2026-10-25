import { NextResponse } from "next/server";
import { handler } from "@/lib/api";
import { cleanPrefix, putEmpty, safeName } from "@/lib/r2";

export const POST = handler(async (req) => {
  const { prefix, name } = await req.json();
  await putEmpty(cleanPrefix(prefix || "") + safeName(String(name)) + "/.keep");
  return NextResponse.json({ ok: true });
});
