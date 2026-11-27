# BRIEF — MagangRadar: Agregator Lowongan Magang Pribadi

> Brief ini untuk agent Claude (Claude Code di VS Code). Kerjakan **per fase secara berurutan**, commit di akhir tiap fase, dan **berhenti lalu minta bantuan** di setiap langkah bertanda `🧑 HUMAN STEP`.

---

## 0. Konteks & tujuan

Pemilik proyek: **Fikri**, mahasiswa ITS Surabaya yang sedang mencari lowongan **magang** di bidang **data engineering, automation, dan AI/ML**. Proyek ini punya dua fungsi:

1. **Alat pribadi**: setiap pagi mengumpulkan lowongan dari beberapa sumber, membersihkan dan menggabungkan duplikat, menilai kecocokan dengan profil Fikri, lalu menampilkannya di web app beserta push notification.
2. **Portofolio data engineering**: kode, arsitektur, dan README harus menunjukkan kemampuan ETL, data modeling, scheduling, data quality, dan LLM extraction.

**Hasil akhir:** web app Next.js terdeploy di Vercel (`magang.fikriaulia.web.id`), database Postgres (Neon), pipeline Python yang berjalan otomatis setiap hari lewat GitHub Actions, PWA dengan push notification, dan mode demo publik untuk recruiter.

Bahasa UI: **Bahasa Indonesia**. Bahasa kode, komentar, dan commit: **English**. Zona waktu: **Asia/Jakarta (WIB)**.

---

## 1. Arsitektur

```
 ┌──────────────── GitHub Actions (cron 06:00 WIB) ───────────────┐
 │  pipeline/ (Python)                                            │
 │  ingest ──► normalize ──► LLM extract ──► dedup ──► score      │
 │     │                                               │          │
 │  sources: Gmail IMAP (job alerts), Greenhouse, Lever│          │
 │                                                     ▼          │
 │                                    data quality checks ──► push│
 └──────────────────────────────┬──────────────────────────────┬──┘
                                ▼                              │
                      Neon PostgreSQL ◄──────────┐             │ Web Push
                                ▲                │             ▼
                                │         web/ (Next.js @ Vercel, PWA)
                                └──────── Hari ini · Tracker · Insight · Pengaturan
```

Prinsip: **pipeline dan web app terpisah total**, hanya berkomunikasi lewat database. Pipeline menulis, web membaca dan mengubah status/pengaturan.

---

## 2. Tech stack (sudah diputuskan, jangan diganti tanpa bertanya)

| Bagian | Pilihan |
|---|---|
| Monorepo | satu repo GitHub, folder `pipeline/` dan `web/` |
| Pipeline | Python 3.12, `uv` untuk dependency, `psycopg[binary]` v3, `httpx`, `beautifulsoup4`, `rapidfuzz`, `pydantic` v2, `anthropic`, `pywebpush`, `pyyaml`, `pytest`, `ruff` |
| LLM | Anthropic API, model `claude-haiku-5-5`, output terstruktur via tool use / JSON schema |
| Database | PostgreSQL di **Neon** (free tier) |
| Schema & migrasi | **Drizzle ORM** + `drizzle-kit` di `web/` (sumber kebenaran skema). Pipeline memakai SQL biasa lewat psycopg. |
| Web | Next.js (App Router, TypeScript strict), Tailwind CSS, shadcn/ui, Recharts untuk grafik |
| Auth | Single user: password dari env `ADMIN_PASSWORD` → session cookie bertanda tangan (`jose`), dicek di `middleware.ts` |
| Push | Web Push (VAPID). Web: service worker + subscribe. Pipeline: `pywebpush` |
| Scheduler | GitHub Actions cron `0 23 * * *` (UTC) = 06:00 WIB, plus `workflow_dispatch` untuk jalan manual |
| Hosting | Vercel (Hobby), root directory `web/` |

Alasan memakai GitHub Actions: gratis, tidak butuh server sendiri, dan Vercel kurang cocok untuk job harian yang berjalan beberapa menit. Proyek ini **tidak memakai VPS sama sekali**.

---

## 3. Struktur repo

```
magang-radar/
├── README.md                  # README portofolio (Fase 7)
├── BRIEF.md                   # file ini
├── .github/workflows/
│   ├── pipeline.yml           # cron harian
│   └── ci.yml                 # lint + test di setiap push/PR
├── pipeline/
│   ├── pyproject.toml
│   ├── config/
│   │   ├── companies.yaml     # daftar board Greenhouse/Lever yang dipantau
│   │   └── email_senders.yaml # pengirim job alert yang dikenali
│   ├── src/magang_radar/
│   │   ├── main.py            # entrypoint: python -m magang_radar.main [--dry-run] [--source X]
│   │   ├── db.py
│   │   ├── models.py          # pydantic models
│   │   ├── sources/
│   │   │   ├── base.py        # interface Source.fetch() -> list[RawItem]
│   │   │   ├── gmail_imap.py
│   │   │   ├── greenhouse.py
│   │   │   └── lever.py
│   │   ├── extract.py         # LLM extraction + cache by content_hash
│   │   ├── normalize.py
│   │   ├── dedup.py
│   │   ├── score.py
│   │   ├── quality.py         # data quality checks
│   │   └── notify.py          # web push
│   └── tests/
│       ├── fixtures/          # contoh email alert & response API (disamarkan)
│       └── test_*.py
└── web/
    ├── package.json
    ├── drizzle.config.ts
    ├── src/db/schema.ts
    ├── drizzle/               # migration SQL hasil generate
    ├── src/app/...            # halaman (lihat §6)
    ├── src/lib/demo-data.ts   # data contoh untuk mode demo
    ├── public/manifest.webmanifest, sw.js, icons/
    └── middleware.ts
```

---

## 4. Skema database

Definisikan di `web/src/db/schema.ts` (Drizzle), lalu generate migration.

- **sources**: `id` serial, `kind` enum(`email`,`greenhouse`,`lever`,`manual`,`instagram`), `name` text, `config` jsonb, `enabled` bool default true.
- **raw_items**: `id` bigserial, `source_id` fk, `external_id` text, `content_hash` text **unique**, `payload` jsonb (data mentah apa adanya), `fetched_at` timestamptz, `processed_at` timestamptz null, `error` text null.
- **jobs**: `id` uuid, `title`, `company`, `company_norm`, `location` text null, `is_remote` bool null, `work_type` enum(`internship`,`fulltime`,`parttime`,`contract`,`unknown`), `is_paid` bool null, `duration_months` int null, `deadline` date null, `summary` text (ringkasan LLM, Bahasa Indonesia, ≤ 3 kalimat), `skills` text[], `url` text, `posted_at` timestamptz null, `first_seen_at`, `last_seen_at`, `dedup_key` text, `score` numeric(5,2), `score_breakdown` jsonb, `triage` enum(`new`,`saved`,`dismissed`) default `new`. Index pada `score`, `first_seen_at`, `dedup_key`.
- **job_sources**: `job_id` fk, `raw_item_id` fk, `source_id` fk, `url` text. PK gabungan (`job_id`,`raw_item_id`). Menyimpan jejak sumber setiap job (lineage).
- **applications**: `id`, `job_id` fk **unique**, `stage` enum(`saved`,`applied`,`interview`,`offer`,`rejected`), `applied_at` date null, `notes` text, `updated_at`.
- **application_events**: `id`, `application_id` fk, `from_stage`, `to_stage`, `at` timestamptz. Dipakai untuk menghitung tingkat respons.
- **profile**: satu baris. `skills` text[], `keywords` text[], `excluded_keywords` text[], `locations` text[] (default `{Surabaya, Remote}`), `weights` jsonb.
- **push_subscriptions**: `endpoint` text unique, `keys` jsonb, `created_at`.
- **pipeline_runs**: `id`, `started_at`, `finished_at`, `status` enum(`running`,`success`,`partial`,`failed`), `stats` jsonb (jumlah fetched/new/duplicate/extracted/failed per sumber), `quality` jsonb (hasil quality check), `error` text.

Seed awal `profile` dengan skill: Python, SQL, PostgreSQL, Next.js, Laravel, Docker, CI/CD, ETL, Data Engineering, Machine Learning, LLM, Automation. Fikri bisa mengubahnya di halaman Pengaturan.

---

## 5. Pipeline: detail per tahap

Satu run = satu baris `pipeline_runs`. Setiap tahap mencatat statistik. **Kegagalan satu sumber tidak boleh menggagalkan run lain** (status jadi `partial`).

### 5.1 Ingest
- **Gmail IMAP** (`gmail_imap.py`): login dengan `GMAIL_ADDRESS` + `GMAIL_APP_PASSWORD`, buka label `GMAIL_LABEL` (default `job-alerts`), ambil email sejak run sukses terakhir (fallback 3 hari). Simpan subject, sender, date, HTML, dan teks ke `raw_items.payload`. Dikenali dari `email_senders.yaml` (LinkedIn, Glints, Kalibrr, JobStreet, dsb.). Satu email alert biasanya berisi banyak lowongan: pecah menjadi beberapa raw item per lowongan bila struktur HTML memungkinkan, kalau tidak serahkan ke LLM untuk dipecah.
- **Greenhouse**: `GET https://boards-api.greenhouse.io/v1/boards/{board_token}/jobs?content=true`.
- **Lever**: `GET https://api.lever.co/v0/postings/{company}?mode=json`.
- Filter awal murah sebelum LLM: buang yang judulnya jelas tidak relevan berdasarkan `excluded_keywords`.
- Idempoten: `content_hash` (sha256 dari konten yang dinormalisasi) mencegah item yang sama diproses dua kali.

> ⚠️ **Jangan pernah men-scrape halaman LinkedIn/Glints/Kalibrr langsung.** Data dari situs-situs itu hanya boleh berasal dari email alert milik Fikri sendiri. Hormati rate limit API publik (jeda antar request, User-Agent yang jelas).

### 5.2 LLM extraction (`extract.py`)
- Input: teks lowongan (potong maks ±8.000 karakter). Output divalidasi pydantic: `title, company, location, is_remote, work_type, is_paid, duration_months, deadline, skills[], summary_id, url`.
- Prompt menegaskan: **jangan mengarang**. Field yang tidak disebut diisi `null`.
- Cache berdasarkan `content_hash` sehingga tidak memanggil LLM ulang. Retry dengan backoff, dan batasi maksimum panggilan per run (`MAX_LLM_CALLS`, default 150) untuk mengontrol biaya.
- Item yang gagal: isi `raw_items.error`, lanjutkan.

### 5.3 Normalize & dedup
- `company_norm`: lowercase, hapus "PT", "Tbk", "Indonesia", tanda baca.
- Normalisasi skill ke bentuk kanonik (mis. "postgres"/"PostgreSQL" → `PostgreSQL`) lewat kamus di `normalize.py`.
- `dedup_key` = `company_norm` + judul yang dinormalisasi. Lowongan dianggap sama bila `company_norm` sama **dan** similarity judul ≥ 90 (`rapidfuzz.token_set_ratio`) dalam 30 hari terakhir. Jika sama: update `last_seen_at` dan tambahkan baris `job_sources`, jangan buat job baru.

### 5.4 Scoring (`score.py`)
Skor 0–100, bobot dari `profile.weights` (default di bawah), simpan rinciannya di `score_breakdown` agar bisa dijelaskan di UI:
- skill overlap 40, kecocokan kata kunci di judul 20, internship 15, lokasi Surabaya/remote 10, berbayar 5, kesegaran (≤ 3 hari) 5, deadline masih berlaku 5.
- Penalti: deadline sudah lewat → skor 0; mengandung `excluded_keywords` → −30.

### 5.5 Data quality (`quality.py`)
Cek minimal dan simpan hasilnya di `pipeline_runs.quality`:
- persentase job tanpa `company` atau `url` (gagal bila > 10%),
- persentase extraction gagal,
- sumber yang menghasilkan 0 item padahal biasanya ada (peringatan),
- tidak ada `deadline` di masa lalu yang masih berstatus `new`.

### 5.6 Notify
Jika ada job baru dengan skor ≥ `PUSH_MIN_SCORE` (default 60), kirim satu push: "🎯 5 lowongan baru cocok hari ini, tertinggi: Data Engineer Intern @ X (87)". Subscription yang mengembalikan 404/410 dihapus.

### 5.7 CLI
`python -m magang_radar.main` dengan opsi `--dry-run` (tidak menulis DB, tidak push), `--source gmail|greenhouse|lever`, `--no-llm` (pakai fixture). Logging terstruktur ke stdout.

---

## 6. Web app: halaman & fitur

Semua halaman kecuali `/login` dan `/demo/*` dilindungi `middleware.ts`. Desain bersih, mobile-first (dipakai dari HP), mendukung dark mode.

1. **`/` Hari ini**: daftar job `triage=new` diurutkan dari skor tertinggi. Kartu berisi judul, perusahaan, lokasi, badge (Remote, Berbayar, Deadline ≤ 7 hari), skor, dan skill (skill yang cocok dengan profil diberi warna berbeda). Aksi cepat: **Simpan** (membuat `applications` stage `saved`), **Abaikan**, **Buka link**. Filter: skor minimal, remote, berbayar, sumber. Header menampilkan status run terakhir dari `pipeline_runs` (waktu, jumlah baru, status).
2. **`/jobs/[id]` Detail**: ringkasan, semua field, rincian skor (`score_breakdown`), daftar sumber (`job_sources`), tombol ubah status.
3. **`/tracker`**: kanban 5 kolom (Disimpan → Dilamar → Interview → Offer / Ditolak), drag-and-drop atau tombol pindah. Setiap perpindahan menulis `application_events`. Catatan per lamaran.
4. **`/insight`**: skill paling dicari (30 hari), skill gap (sering diminta tapi belum ada di profil), lowongan baru per minggu, perusahaan teraktif, funnel lamaran dan tingkat respons, serta riwayat `pipeline_runs` (grafik sederhana sukses/gagal).
5. **`/settings`**: edit `profile` (skill, kata kunci, kata kunci yang dikecualikan, lokasi, bobot skor), tombol **Aktifkan notifikasi** (subscribe push), tombol **Kirim notifikasi tes**.
6. **`/login`**: satu field password.
7. **`/add` Tambah manual**: untuk lowongan dari Instagram atau sumber lain yang tidak otomatis. Form menerima salah satu atau gabungan dari: **link** (mis. URL postingan IG, disimpan sebagai `url`, **tidak di-fetch/di-scrape**), **teks tempelan** (caption/isi lowongan), dan **upload screenshot/poster** (JPG/PNG, maks 5 MB). Server Action memanggil Claude (`claude-haiku-5-5`, input gambar untuk screenshot) dengan skema ekstraksi yang sama seperti §5.2, lalu menampilkan **hasil ekstraksi untuk direview dan diedit** sebelum disimpan. Saat disimpan: buat `raw_items` (source `manual`, payload berisi link + teks; gambar tidak disimpan, cukup hasil ekstraksinya), jalankan dedup + scoring yang sama (porting logika skor ke TypeScript di `web/src/lib/score.ts`, dengan test yang memastikan hasilnya identik dengan versi Python untuk fixture yang sama). Field opsional: nama akun sumber (mis. `@infolokerjatim`). Tombol "Tambah manual" juga muncul di header halaman Hari ini.
8. **`/demo`** (publik, read-only): tampilan yang sama dengan data dari `src/lib/demo-data.ts` (perusahaan dan lowongan fiktif), banner "Mode demo, data contoh". Tidak menyentuh database. Ini yang dibagikan ke recruiter.

Mutasi memakai Server Actions. Koneksi DB memakai driver serverless Neon (`@neondatabase/serverless`) dengan Drizzle.

**PWA:** `manifest.webmanifest` (nama "MagangRadar", ikon 192/512, `display: standalone`), `sw.js` untuk menangani event `push` dan `notificationclick` (buka `/`). Di halaman Pengaturan, tampilkan catatan bahwa di iPhone notifikasi hanya berfungsi setelah web di-"Add to Home Screen".

---

## 7. Environment variables

Buat `.env.example` di `pipeline/` dan `web/`. **Jangan pernah commit nilai asli.**

| Variabel | Dipakai di | Keterangan |
|---|---|---|
| `DATABASE_URL` | pipeline, web | connection string Neon (pooled untuk web) |
| `ANTHROPIC_API_KEY` | pipeline, web | web memakainya untuk ekstraksi di form `/add` |
| `GMAIL_ADDRESS`, `GMAIL_APP_PASSWORD`, `GMAIL_LABEL` | pipeline | App Password Google (butuh 2FA aktif) |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | pipeline, web | generate dengan `npx web-push generate-vapid-keys`; subject `mailto:<email Fikri>` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | web | sama dengan `VAPID_PUBLIC_KEY` |
| `ADMIN_PASSWORD`, `SESSION_SECRET` | web | secret acak ≥ 32 karakter |
| `PUSH_MIN_SCORE`, `MAX_LLM_CALLS` | pipeline | opsional |

---

## 8. Fase pengerjaan

Setiap fase: kerjakan → jalankan test/lint → update README bagian terkait → commit (`feat(phase-N): ...`). Laporkan ringkasan ke Fikri di akhir tiap fase.

### Fase 0: Setup
- Inisialisasi repo, struktur folder, `.gitignore` (termasuk `.env*` kecuali `.env.example`), `uv` project, Next.js app, Tailwind, shadcn/ui, ruff, ESLint, Prettier.
- `ci.yml`: ruff + pytest (pipeline), lint + typecheck + build (web).
- 🧑 **HUMAN STEP:** buat repo GitHub kosong `magang-radar` dan berikan URL-nya. Pastikan `gh auth login` sudah dilakukan.

### Fase 1: Database
- 🧑 **HUMAN STEP:** buat project Neon (region Singapore), berikan `DATABASE_URL` untuk diisi ke `.env` lokal.
- Tulis skema Drizzle, generate & jalankan migration, seed `profile` dan `sources`.
- Verifikasi: semua tabel ada, seed masuk.

### Fase 2: Pipeline (sumber API dulu)
- Implementasi Greenhouse + Lever, extract, normalize, dedup, score, quality, `pipeline_runs`. Isi `companies.yaml` dengan ± 10 contoh board publik perusahaan tech yang relevan (verifikasi board-nya benar-benar ada; yang gagal dihapus).
- Unit test untuk normalize, dedup, score, dan parser (memakai fixture, tanpa jaringan).
- 🧑 **HUMAN STEP:** berikan `ANTHROPIC_API_KEY`.
- Verifikasi: `--dry-run` berjalan, lalu satu run sungguhan mengisi tabel `jobs`.

### Fase 3: Sumber Gmail
- 🧑 **HUMAN STEP:** Fikri mengaktifkan job alert di LinkedIn/Glints/Kalibrr/JobStreet, membuat filter Gmail yang memberi label `job-alerts`, mengaktifkan 2FA, membuat App Password, lalu memberikan `GMAIL_ADDRESS` + `GMAIL_APP_PASSWORD`.
- Implementasi `gmail_imap.py`, simpan 2–3 contoh email (disamarkan) sebagai fixture dan buat test parsernya.
- Verifikasi: lowongan dari email masuk, duplikat dengan sumber API tergabung lewat `job_sources`.

### Fase 4: Web app inti
- Auth (login, middleware), halaman Hari ini, Detail, Tracker, Pengaturan (tanpa push dulu), dan form **Tambah manual** (`/add`).
- Verifikasi di lokal (`npm run dev`) dengan data dari Fase 2–3: login berhasil, simpan/abaikan berfungsi, kanban menulis `application_events`.

### Fase 5: Insight, PWA & push
- Halaman Insight, manifest, service worker, subscribe, notifikasi tes, `notify.py` di pipeline.
- Generate VAPID keys (agent boleh generate sendiri, lalu tampilkan ke Fikri untuk disimpan).
- Halaman `/demo` dengan data fiktif.

### Fase 6: Otomasi & deploy
- `pipeline.yml`: cron `0 23 * * *` + `workflow_dispatch`, setup `uv`, jalankan pipeline, secrets dari GitHub Secrets. Timeout 15 menit. Jika gagal, workflow merah (GitHub otomatis mengirim email).
- 🧑 **HUMAN STEP:** isi GitHub Secrets (agent boleh menjalankan `gh secret set` jika Fikri menyetujui dan memberikan nilainya lewat terminal, **jangan menuliskannya ke file**).
- Deploy Vercel:
  - 🧑 **HUMAN STEP:** `vercel login` (akun Hobby Fikri).
  - `vercel link` dengan root directory `web/`, tambahkan env vars production (`vercel env add`), lalu `vercel --prod`.
  - Atau, bila Fikri lebih suka lewat dashboard: import repo di vercel.com, set Root Directory `web`, isi env vars, deploy. Setelah itu setiap push ke `main` otomatis deploy.
- Domain: 🧑 **HUMAN STEP:** tambahkan `magang.fikriaulia.web.id` di Vercel → Project → Domains, lalu buat record DNS `CNAME magang → cname.vercel-dns.com` di pengelola DNS domain Fikri (ikuti nilai persis yang ditampilkan Vercel).
- Verifikasi produksi: login, data tampil, install PWA di HP, jalankan workflow manual (`gh workflow run pipeline.yml`) dan pastikan push notification sampai.

### Fase 7: README portofolio
README harus bisa dibaca recruiter dalam 2 menit:
- Masalah (cari magang di banyak situs, manual, sering terlewat) → solusi → link demo `/demo` → screenshot/GIF.
- Diagram arsitektur (Mermaid), alasan pemilihan teknologi (mengapa GitHub Actions, mengapa pipeline dan web dipisah, mengapa email alert dan bukan scraping).
- Penjelasan data model, dedup, scoring, dan data quality.
- Angka nyata dari `pipeline_runs` (jumlah sumber, lowongan per minggu, persentase duplikat yang tergabung, biaya LLM per run).
- Cara menjalankan lokal, dan keterbatasan serta rencana ke depan.

### Fase 8 (opsional, kerjakan hanya jika Fikri meminta): Instagram otomatis via API resmi
- Sumber `instagram` memakai **Instagram Graph API — Business Discovery** (resmi), bukan scraping.
- 🧑 **HUMAN STEP:** ubah akun IG Fikri ke Business/Creator, hubungkan ke Facebook Page, buat Meta App, lalu dapatkan long-lived access token + IG user ID.
- Pantau daftar akun info lowongan di `config/instagram_accounts.yaml` (hanya akun Business/Creator yang bisa dibaca). Ambil caption + gambar postingan terbaru; ekstraksi memakai input gambar karena lowongan IG umumnya berupa poster.
- Hormati rate limit Graph API; token yang kedaluwarsa harus memunculkan peringatan di `pipeline_runs`, bukan menggagalkan seluruh run.

---

## 9. Aturan kerja untuk agent

- Ikuti stack & skema di atas. Jika menemukan alasan kuat untuk mengubahnya, **tanya dulu**.
- Jangan pernah commit secret, isi `.env`, atau data pribadi asli (email asli, isi lamaran). Fixture harus disamarkan.
- Jangan scrape situs yang melarangnya (lihat §5.1).
- Setiap fungsi pipeline yang penting punya unit test. CI harus hijau sebelum lanjut fase berikutnya.
- Saat menemui langkah `🧑 HUMAN STEP`, berhenti, jelaskan **persis** apa yang harus Fikri lakukan (langkah klik demi klik bila perlu), lalu tunggu.
- Fikri memakai macOS (MacBook Air M2) dan kadang Windows. Tulis perintah yang berjalan di macOS, dan sebutkan padanannya bila ada perbedaan.
- Jaga biaya: LLM hanya untuk ekstraksi, dengan cache dan batas per run.

---

## 10. Definition of done

- [ ] `https://magang.fikriaulia.web.id` aktif, terlindungi login, dan `/demo` bisa diakses publik.
- [ ] Pipeline berjalan otomatis setiap hari 06:00 WIB dan tercatat di `pipeline_runs`; run manual bisa dipicu dari GitHub.
- [ ] Minimal 3 sumber aktif (Gmail + Greenhouse + Lever), dengan duplikat lintas sumber tergabung.
- [ ] Form Tambah manual menerima link/teks/screenshot, menampilkan hasil ekstraksi untuk direview, lalu menyimpannya dengan dedup + skor.
- [ ] Setiap job punya skor + rincian; halaman Hari ini, Detail, Tracker, Insight, Pengaturan berfungsi di HP.
- [ ] PWA bisa di-install, push notification diterima setelah pipeline berjalan.
- [ ] CI hijau, test pipeline lulus, tidak ada secret di riwayat git.
- [ ] README portofolio lengkap dengan diagram, screenshot, dan angka.