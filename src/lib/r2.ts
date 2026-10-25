import {
  S3Client, ListObjectsV2Command, PutObjectCommand, GetObjectCommand,
  DeleteObjectCommand, DeleteObjectsCommand, HeadObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { createHash, randomBytes } from "crypto";

const BUCKET = process.env.R2_BUCKET as string;
let client: S3Client | null = null;

function r2() {
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID as string,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY as string,
      },
      // R2 belum mendukung header checksum otomatis dari SDK versi baru
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  return client;
}

/* ---------- path ---------- */
export function cleanPath(p: string) {
  if (p.startsWith("/")) throw new Error("Path tidak valid");
  const parts = p.split("/").filter(Boolean);
  if (parts.some((s) => s === "." || s === "..")) throw new Error("Path tidak valid");
  if (parts.some((s) => s === ".meta")) throw new Error("Path tidak valid");
  return parts.join("/");
}
export const cleanPrefix = (p: string) => { const c = cleanPath(p); return c ? c + "/" : ""; };
export const cleanKey = (k: string) => { const c = cleanPath(k); if (!c) throw new Error("Path tidak valid"); return c; };
export const safeName = (n: string) => {
  const s = n.replace(/[\\/]/g, "_").trim();
  if (!s || s === ".keep" || s === "." || s === "..") throw new Error("Nama tidak valid");
  return s;
};

/* ---------- list ---------- */
export type FileItem = { key: string; name: string; size: number; modified: string };
export type FolderItem = { name: string; prefix: string };

export async function listDir(prefix: string) {
  const folders: FolderItem[] = [];
  const files: FileItem[] = [];
  let token: string | undefined;
  do {
    const r = await r2().send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix, Delimiter: "/", ContinuationToken: token }));
    for (const p of r.CommonPrefixes ?? []) {
      const name = p.Prefix!.slice(prefix.length, -1);
      if (prefix === "" && name === ".meta") continue;
      folders.push({ name, prefix: p.Prefix! });
    }
    for (const o of r.Contents ?? []) {
      const name = o.Key!.slice(prefix.length);
      if (!name || name === ".keep") continue;
      files.push({ key: o.Key!, name, size: o.Size ?? 0, modified: (o.LastModified ?? new Date()).toISOString() });
    }
    token = r.NextContinuationToken;
  } while (token);
  folders.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));
  return { folders, files };
}

async function listAllKeys(prefix: string) {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const r = await r2().send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix, ContinuationToken: token }));
    for (const o of r.Contents ?? []) keys.push(o.Key!);
    token = r.NextContinuationToken;
  } while (token);
  return keys;
}

export async function getStorageUsage() {
  let bytes = 0;
  let token: string | undefined;
  do {
    const r = await r2().send(new ListObjectsV2Command({ Bucket: BUCKET, ContinuationToken: token }));
    for (const o of r.Contents ?? []) {
      if (o.Key?.startsWith(".meta/") || o.Key?.endsWith("/.keep")) continue;
      bytes += o.Size ?? 0;
    }
    token = r.NextContinuationToken;
  } while (token);
  return bytes;
}

/* ---------- object ---------- */
export function signedGet(key: string, opts: { download?: boolean; name?: string } = {}) {
  const name = opts.name ?? key.split("/").pop()!;
  return getSignedUrl(r2(), new GetObjectCommand({
    Bucket: BUCKET, Key: key,
    ResponseContentDisposition: `${opts.download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(name)}`,
  }), { expiresIn: 3600 });
}

export function signedPut(key: string, type: string) {
  return getSignedUrl(r2(), new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: type }), { expiresIn: 900 });
}

export async function putEmpty(key: string) {
  await r2().send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: "" }));
}

export async function headObject(key: string) {
  try {
    const r = await r2().send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return { size: r.ContentLength ?? 0, modified: r.LastModified?.toISOString() ?? "" };
  } catch { return null; }
}

async function getJson<T>(key: string): Promise<T | null> {
  try {
    const r = await r2().send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    return JSON.parse(await r.Body!.transformToString()) as T;
  } catch { return null; }
}
const putJson = (key: string, v: unknown) =>
  r2().send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: JSON.stringify(v), ContentType: "application/json" }));

async function removeMany(keys: string[]) {
  for (let i = 0; i < keys.length; i += 1000) {
    await r2().send(new DeleteObjectsCommand({
      Bucket: BUCKET, Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
    }));
  }
}

/* ---------- share ---------- */
const byKey = (key: string) => `.meta/by-key/${createHash("sha1").update(key).digest("hex")}.json`;
const byToken = (t: string) => `.meta/shares/${t}.json`;

export type ShareTarget = { key: string; folder?: boolean };

export async function getShareToken(key: string) {
  return (await getJson<{ token: string }>(byKey(key)))?.token ?? null;
}
export async function createShare(key: string, folder = false) {
  const existing = await getShareToken(key);
  if (existing) return existing;
  const token = randomBytes(8).toString("base64url");
  const payload: ShareTarget = folder ? { key, folder: true } : { key };
  await putJson(byToken(token), payload);
  await putJson(byKey(key), { token });
  return token;
}
export async function revokeShare(key: string) {
  const t = await getShareToken(key);
  if (t) await removeMany([byToken(t), byKey(key)]);
}
export async function resolveShare(token: string) {
  // Keep accepting tokens generated by older deployments while rejecting
  // path traversal and arbitrary object-key input.
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(token)) return null;
  const share = await getJson<ShareTarget>(byToken(token));
  if (!share || typeof share.key !== "string") return null;
  try {
    if (share.folder === true) return { key: cleanPrefix(share.key), folder: true };
    return { key: cleanKey(share.key), folder: false };
  } catch {
    return null;
  }
}

/* ---------- delete ---------- */
export async function deleteFile(key: string) {
  await revokeShare(key);
  await r2().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

export async function deleteFolder(prefix: string) {
  if (!prefix) throw new Error("Tidak bisa menghapus root");
  await revokeShare(prefix);
  const keys = await listAllKeys(prefix);
  const real = keys.filter((k) => !k.endsWith("/.keep"));
  for (let i = 0; i < real.length; i += 25) await Promise.all(real.slice(i, i + 25).map(revokeShare));
  await removeMany(keys);
}
