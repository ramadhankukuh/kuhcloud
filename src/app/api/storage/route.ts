import { NextResponse } from "next/server";
import { handler } from "@/lib/api";
import { getStorageUsage } from "@/lib/r2";

export const dynamic = "force-dynamic";

export const GET = handler(async () => {
  const limitGb = Number(process.env.R2_STORAGE_LIMIT_GB ?? "10");
  if (!Number.isFinite(limitGb) || limitGb <= 0) throw new Error("R2_STORAGE_LIMIT_GB tidak valid");
  const limit = limitGb * 1024 ** 3;
  const used = await getStorageUsage();
  return NextResponse.json({ used, limit, remaining: Math.max(limit - used, 0) });
});
