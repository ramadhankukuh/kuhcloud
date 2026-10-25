import { NextResponse } from "next/server";
import { handler } from "@/lib/api";
import { cleanPrefix, listDir, signedGet } from "@/lib/r2";
import { kindOf } from "@/lib/util";

export const dynamic = "force-dynamic";

export const GET = handler(async (req) => {
  const prefix = cleanPrefix(new URL(req.url).searchParams.get("p") || "");
  const { folders, files } = await listDir(prefix);
  const out = await Promise.all(
    files.map(async (f, i) => ({
      ...f,
      thumb: i < 150 && kindOf(f.name) === "image" ? await signedGet(f.key) : undefined,
    })),
  );
  return NextResponse.json({ folders, files: out });
});
