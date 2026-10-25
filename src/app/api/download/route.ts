import { handler, redirectTo } from "@/lib/api";
import { cleanKey, signedGet } from "@/lib/r2";

export const dynamic = "force-dynamic";

export const GET = handler(async (req) => {
  const u = new URL(req.url);
  const key = cleanKey(u.searchParams.get("key") || "");
  return redirectTo(await signedGet(key, { download: u.searchParams.get("dl") === "1" }));
});
