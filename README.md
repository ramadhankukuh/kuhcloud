# Drive Pribadi (Next.js + Cloudflare R2)

Cloud storage pribadi ala Google Drive: folder, upload drag & drop, preview, tampilan grid/list,
tautan berbagi publik, dan login admin. Tampilan responsif (HP & desktop) + dark mode otomatis.

## 1. Siapkan Cloudflare R2
1. Dashboard Cloudflare → **R2** → buat bucket (mis. `drive`). Biarkan bucket **private**.
2. **R2 → Manage API Tokens** → buat token dengan izin **Object Read & Write** untuk bucket itu.
   Catat `Account ID`, `Access Key ID`, `Secret Access Key`.
3. Buka bucket → **Settings → CORS policy**, tempel (ganti domain produksimu):

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://drive.domainmu.com"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "MaxAgeSeconds": 3600
  }
]
```
CORS wajib karena browser upload langsung ke R2 (tidak lewat server, jadi tidak ada batas ukuran Vercel).

## 2. Jalankan
```bash
cp .env.example .env.local   # isi semua nilainya
npm install
npm run dev                  # http://localhost:3000
```
Buat `SESSION_SECRET` dengan `openssl rand -hex 32`.

Atur batas kapasitas yang ditampilkan di admin melalui `R2_STORAGE_LIMIT_GB` (default `10`).

## 3. Deploy
Vercel / Node server biasa: set env yang sama, lalu `npm run build && npm start`.
Jangan lupa tambahkan domain produksi ke CORS R2.

## Cara kerja
- **Folder** = prefix di R2 (folder kosong ditandai objek `.keep`).
- **Berbagi**: membuat token acak, disimpan di `.meta/` dalam bucket yang sama. Link: `/s/<token>`.
  Menghentikan berbagi menghapus token. File tetap private; link publik hanya membuka satu file.
- **Login admin**: tersedia di `/a`; password dari `ADMIN_PASSWORD`, sesi cookie httpOnly bertanda tangan HMAC (7 hari).
- Semua route admin (`/api/files`, `/api/upload`, `/api/delete`, dst.) menolak request tanpa sesi.

## Struktur
```
src/app/a/page.tsx              halaman admin
src/app/drive/DriveClient.tsx   UI utama admin
src/app/s/[token]/page.tsx      halaman publik file yang dibagikan
src/app/api/*                   route handler (admin + publik /api/s/[token])
src/lib/r2.ts                   semua akses R2 (list, presign, share, delete)
src/lib/auth.ts, api.ts         sesi & guard
```

## Ide lanjutan
Rename/pindah file, berbagi folder, kedaluwarsa tautan, kuota penyimpanan, thumbnail PDF/video.
