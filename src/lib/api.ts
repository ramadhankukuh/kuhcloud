import { NextResponse } from "next/server";
import { isAdmin } from "./auth";

// Bungkus route admin: cek login + tangkap error jadi JSON.
export function handler(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    if (!(await isAdmin())) return NextResponse.json({ error: "Belum login" }, { status: 401 });
    try {
      return await fn(req);
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message || "Terjadi kesalahan" }, { status: 400 });
    }
  };
}

export function redirectTo(url: string) {
  const r = NextResponse.redirect(url, 302);
  r.headers.set("Cache-Control", "no-store");
  return r;
}
