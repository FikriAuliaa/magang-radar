# BRIEF — MagangRadar: Fitur Sumber Instagram

> Brief ini untuk agent Claude (Claude Code di VS Code). Proyek MagangRadar **sudah berjalan dan terdeploy** (pipeline Python di GitHub Actions, web Next.js di Vercel, Postgres di Neon). Tugasmu hanya **menambahkan Instagram sebagai sumber lowongan otomatis**. Berhenti dan minta bantuan di setiap langkah bertanda `🧑 HUMAN STEP`.

---

## 0. Sebelum mulai: pahami kode yang ada

Implementasi aktual bisa berbeda dari rencana awal. **Jangan berasumsi**, baca dulu:
- struktur `pipeline/` (interface sumber, cara raw item disimpan, extract, dedup, score, `pipeline_runs`),
- skema DB di `web/` (Drizzle) dan migration terakhir,
- workflow `.github/workflows/pipeline.yml`,
- halaman Pengaturan dan form Tambah manual di `web/`.

Lalu tulis ringkasan singkat ke Fikri: bagaimana sumber lain diimplementasikan, dan rencanamu menambahkan Instagram dengan pola yang sama. **Tunggu persetujuan sebelum menulis kode.**

---

## 1. Tujuan

Setiap run harian, pipeline mengambil postingan terbaru dari daftar akun Instagram info magang (mis. `@maganginfo_`), mengekstrak lowongannya, lalu memprosesnya lewat alur yang sudah ada (normalize → dedup → score → tampil di halaman Hari ini). Daftar akun bisa dikelola dari web tanpa mengubah kode.

**Wajib lewat API resmi Meta (Instagram Graph API — Business Discovery). Dilarang scraping instagram.com dalam bentuk apa pun.**

---

## 2. Yang sudah disiapkan & teruji (30 Nov 2026)

| Item | Nilai |
|---|---|
| Akun IG "kunci" | `magangradar.bot` (Creator), terhubung ke Facebook Page **MagangRadar** |
| Meta App | **MagangRadar**, App ID `1177764878156755`, mode development, use case Instagram API dengan setup *Facebook login* |
| IG user ID (`IG_USER_ID`) | `17841412911937457` |
| Permission yang dibutuhkan | `instagram_basic`, `instagram_manage_insights`, `pages_read_engagement`, `pages_show_list`, `business_management` |
| Graph API version | `v27.0` |

Catatan dari uji coba:
- Tanpa `instagram_manage_insights`, API mengembalikan `(#10) Application does not have permission for this action`.
- Query berikut **sudah terbukti berhasil** di Graph API Explorer:

```
GET https://graph.facebook.com/v27.0/17841412911937457
  ?fields=business_discovery.username(maganginfo_){
     username,name,followers_count,media_count,
     media.limit(25){id,caption,media_type,media_url,permalink,timestamp,children{media_url,media_type}}
  }
  &access_token=...
```

- Paginasi: `media.after(<cursor>).limit(25)` memakai `paging.cursors.after` dari respons sebelumnya.
- `media_type` bisa `IMAGE`, `CAROUSEL_ALBUM`, atau `VIDEO`. Carousel menyimpan gambar di `children`.
- Akun target harus Business/Creator. Akun pribadi atau age-gated tidak mengembalikan data. Story tidak tersedia.
- Contoh nyata dari `@maganginfo_`: caption umumnya **sudah memuat** perusahaan, posisi, deadline, lokasi, dan cara melamar (link/email), ditutup disclaimer akun. Banyak postingan yang tidak relevan untuk Fikri (beauty, HR, content creator), jadi filter dan skoring tetap penting.

---

## 3. Pekerjaan

### 3.1 Database (migration Drizzle baru)
- Pastikan `sources.kind` mendukung `instagram` (tambahkan ke enum jika belum ada).
- Tabel baru **`instagram_accounts`**: `id`, `username` text unique (tanpa `@`, lowercase), `label` text null, `enabled` bool default true, `last_media_id` text null, `last_checked_at` timestamptz null, `last_status` enum(`ok`,`not_found`,`not_business`,`error`) null, `last_error` text null, `created_at`.
- Seed: `maganginfo_`.
- Tabel **`integration_tokens`** (hanya jika strategi token di §3.3 membutuhkannya): `provider` text PK, `token_encrypted` text, `expires_at` timestamptz null, `updated_at`. Enkripsi AES-GCM dengan kunci dari env `TOKEN_ENCRYPTION_KEY`. Jangan pernah menyimpan token plaintext di DB maupun log.

### 3.2 Sumber `pipeline/src/magang_radar/sources/instagram.py`
Ikuti interface sumber yang sudah ada.
- Ambil semua akun `enabled=true` dari `instagram_accounts`.
- Untuk tiap akun: panggil Business Discovery (§2), ambil postingan **sejak `last_media_id`** (berhenti saat menemukannya; batas maks 50 postingan per akun per run; untuk akun baru cukup 25 terbaru).
- Simpan setiap postingan sebagai raw item: `external_id` = media id, `content_hash` dari caption + permalink, `payload` berisi `username`, `caption`, `permalink`, `timestamp`, `media_type`, dan daftar URL gambar (gambar utama + `children`). **Jangan mengunduh atau menyimpan file gambar.**
- Update `last_media_id`, `last_checked_at`, `last_status`. Akun yang error (tidak ditemukan, bukan akun bisnis, dsb.) dicatat statusnya dan dilewati. **Satu akun gagal tidak boleh menggagalkan sumber lain.**
- Hormati rate limit: jeda singkat antar akun; tangani error rate limit (kode 4/17/32/613) dengan berhenti sopan untuk run itu dan mencatat status `partial`.
- Tangani error token kedaluwarsa (kode 190) dengan status `partial` + peringatan jelas di `pipeline_runs.quality`, bukan crash.

### 3.3 Strategi access token
Token dari Graph API Explorer hanya berlaku ±1–2 jam. Implementasikan dan **verifikasi** salah satu strategi ini sesuai urutan, lalu laporkan mana yang dipakai:

1. **Page access token yang tidak kedaluwarsa.** Tukar user token menjadi long-lived (60 hari), lalu ambil Page access token dari `GET /me/accounts`. Page token yang diturunkan dari long-lived user token biasanya tidak kedaluwarsa. **Uji apakah `business_discovery` berhasil dengan Page token ini.** Jika berhasil, simpan sebagai secret dan selesai, tanpa perlu refresh.
2. **Jika tidak berhasil:** pakai long-lived user token (60 hari), simpan terenkripsi di `integration_tokens`, dan perpanjang otomatis di setiap run bila sisa umurnya < 15 hari lewat `GET /oauth/access_token?grant_type=fb_exchange_token&client_id={META_APP_ID}&client_secret={META_APP_SECRET}&fb_exchange_token={token}`. Token awal diambil dari secret `IG_ACCESS_TOKEN` hanya jika tabel masih kosong.

Untuk keduanya: tampilkan tanggal kedaluwarsa token (jika ada) di halaman Pengaturan dan di `pipeline_runs.quality`. Jika token sudah tidak valid, tampilkan banner peringatan di halaman Hari ini beserta langkah pembaruannya.

🧑 **HUMAN STEP (token):** pandu Fikri langkah demi langkah:
1. Buka Graph API Explorer, pilih app MagangRadar, centang kelima permission di §2, klik **Generate Access Token**, lalu setujui.
2. Salin token, buka **Access Token Debugger**, tempel token, klik **Extend Access Token** untuk mendapatkan token 60 hari.
3. Ambil **App Secret** di App settings → Basic.
4. Isi sendiri ke `.env` lokal dan GitHub Secrets (agent boleh menjalankan `gh secret set NAMA` yang meminta nilai lewat prompt terminal, **jangan menulis nilainya ke file atau ke chat**).

### 3.4 Ekstraksi
- Pakai fungsi ekstraksi LLM yang sudah ada, dengan instruksi tambahan untuk konteks Instagram:
  - **Ekstrak dari caption dulu.** Abaikan disclaimer akun, hashtag, dan ajakan follow.
  - **Satu postingan bisa berisi beberapa posisi** (mis. daftar 7 posisi). Hasilkan satu job per posisi, semuanya merujuk ke `permalink` yang sama sebagai sumber.
  - Bedakan **link pendaftaran/email** (masuk ke `url` job bila ada) dari `permalink` IG (disimpan di `job_sources`).
- **Input gambar hanya jika perlu**: bila hasil ekstraksi dari caption tidak memuat perusahaan atau posisi, ambil maksimal 3 gambar pertama (URL dari payload) dan kirim sebagai input gambar ke Claude. URL gambar IG bisa kedaluwarsa, jadi proses di run yang sama saat diambil.
- Filter murah sebelum LLM: lewati caption yang jelas di luar minat Fikri berdasarkan `profile.excluded_keywords`. Postingan yang dilewati tetap dicatat (statistik `skipped`).
- Hitung pemakaian LLM ke batas `MAX_LLM_CALLS` yang sudah ada.

### 3.5 Dedup
Lowongan yang sama sering diposting ulang oleh banyak akun info magang, dan juga ada di sumber lain. Pastikan logika dedup yang ada menggabungkannya (tambah baris `job_sources`, bukan job baru). Tambahkan test dengan dua postingan dari akun berbeda untuk lowongan yang sama.

### 3.6 Web
- **Pengaturan → Akun Instagram**: daftar akun (username, label, aktif/nonaktif, status terakhir, waktu cek terakhir), tambah akun (validasi format username, tanpa `@`), nonaktifkan, hapus. Tombol **Cek akun** memanggil Server Action yang menguji Business Discovery untuk satu username dan menampilkan hasilnya (nama akun, jumlah postingan, atau pesan "akun tidak ditemukan / bukan akun bisnis").
- Tampilkan status token (§3.3).
- Kartu job dari Instagram menampilkan badge **Instagram** dan nama akun sumber (`@maganginfo_`) dengan link ke postingan.
- Halaman Insight: tambahkan jumlah lowongan per akun Instagram (30 hari), supaya Fikri tahu akun mana yang paling berguna.
- Server Action yang memanggil Graph API butuh env Vercel yang sama (§4).

### 3.7 Workflow & konfigurasi
- Tambahkan env baru ke `pipeline.yml` (dari GitHub Secrets) dan ke `.env.example` di `pipeline/` dan `web/`.
- Sumber Instagram bisa dimatikan lewat env `INSTAGRAM_ENABLED=false` tanpa mengubah kode.
- Tambahkan opsi CLI `--source instagram` untuk run manual.

---

## 4. Environment variables baru

| Variabel | Dipakai di | Keterangan |
|---|---|---|
| `IG_USER_ID` | pipeline, web | `17841412911937457` (bukan secret, boleh di `.env.example` sebagai contoh) |
| `IG_ACCESS_TOKEN` | pipeline, web | token awal (strategi 2) atau Page token (strategi 1) |
| `META_APP_ID` | pipeline | `1177764878156755` |
| `META_APP_SECRET` | pipeline | secret, hanya untuk refresh token |
| `TOKEN_ENCRYPTION_KEY` | pipeline, web | hanya jika memakai `integration_tokens`; 32 byte acak (base64) |
| `INSTAGRAM_ENABLED` | pipeline | default `true` |
| `GRAPH_API_VERSION` | pipeline, web | default `v27.0` |

---

## 5. Test

- Fixture dari bentuk respons nyata Business Discovery (§2): satu akun dengan `IMAGE`, `CAROUSEL_ALBUM` (dengan `children`), dan `VIDEO`; serta respons error (#10, #190, akun tidak ditemukan). Data publik boleh, tetapi ganti email/nomor pribadi di caption dengan contoh fiktif.
- Unit test: parsing respons, paginasi dan berhenti di `last_media_id`, penanganan error per akun, pemecahan satu postingan multi-posisi menjadi beberapa job, dedup lintas akun, logika refresh token (mock HTTP; **tidak ada panggilan jaringan nyata di CI**).
- Satu run manual sungguhan setelah token terpasang: `python -m magang_radar.main --source instagram`, lalu verifikasi hasilnya di web produksi.

---

## 6. Urutan kerja

1. Baca kode yang ada → ringkasan + rencana → tunggu persetujuan.
2. Migration DB + seed.
3. Sumber `instagram.py` + test (dengan fixture, tanpa token).
4. Ekstraksi khusus Instagram + dedup + test.
5. 🧑 HUMAN STEP token (§3.3) → implementasi dan verifikasi strategi token.
6. UI Pengaturan, badge, Insight.
7. Update workflow & secrets → jalankan `gh workflow run pipeline.yml` → cek hasil di produksi.
8. Update README: tambahkan Instagram ke diagram arsitektur dan daftar sumber, jelaskan bahwa datanya diambil lewat API resmi (bukan scraping) beserta strategi tokennya.

Commit per langkah (`feat(instagram): ...`), CI harus hijau sebelum lanjut.

---

## 7. Aturan

- Jangan scrape instagram.com, jangan pakai library tidak resmi (Instaloader, dsb.), jangan login ke Instagram secara otomatis.
- Jangan commit atau mencetak token/secret ke log. Redaksi `access_token` dari URL saat logging error.
- Jangan mengubah perilaku sumber lain kecuali untuk perbaikan dedup yang memang dibutuhkan, dan laporkan jika melakukannya.
- Fikri memakai macOS. Tulis perintah untuk macOS.

---

## 8. Definition of done

- [ ] Run harian mengambil postingan baru dari semua akun aktif di `instagram_accounts` lewat Business Discovery, tanpa scraping.
- [ ] Lowongan dari Instagram muncul di halaman Hari ini dengan badge Instagram dan link ke postingan; postingan multi-posisi menjadi beberapa job.
- [ ] Repost lowongan yang sama dari akun berbeda/sumber lain tergabung menjadi satu job.
- [ ] Akun bisa ditambah, dicek, dan dinonaktifkan dari halaman Pengaturan.
- [ ] Token tidak perlu diperbarui manual secara rutin (strategi 1), atau diperpanjang otomatis dengan peringatan jelas sebelum/ketika gagal (strategi 2).
- [ ] Error satu akun atau token tidak membuat seluruh pipeline gagal; status tercatat di `pipeline_runs`.
- [ ] Test lulus tanpa jaringan, CI hijau, tidak ada secret di riwayat git, README diperbarui.
