# FertiFlow Admin API (Next.js + Firebase)

Backend API pengganti Laravel. Frontend admin tetap memakai Vite/React di
`../admin_fertiflow`.

Project Firebase yang dipakai: **`nama-project-kamu`**.

## Stack

- Next.js App Router (Route Handlers / API routes)
- Firebase Admin SDK
- Firestore, Firebase Auth, Firebase Storage
- Nodemailer (SMTP) untuk email tanggapan admin
- Port dev API: `3001`
- Port dev frontend: `5173`

## 1. Setup Firebase (manual)

Buka [Firebase Console](https://console.firebase.google.com/project/nama-project-kamu/overview)
untuk project `nama-project-kamu`.

1. **Aktifkan Firestore**
   - Menu Build > Firestore Database > Create database.
   - Pilih lokasi, misalnya `asia-southeast2` (Jakarta).
   - Mode production atau test, keduanya bisa; API memakai Admin SDK.

2. **Aktifkan Authentication**
   - Menu Build > Authentication > Sign-in method.
   - Aktifkan provider **Email/Password**.
   - Tanpa langkah ini login akan gagal dengan pesan
     `PASSWORD_LOGIN_DISABLED` dari Firebase.

3. **Buat Web App untuk mengambil API key**
   - Project settings > General > Your apps > Web (`</>`).
   - Daftarkan app, lalu copy `apiKey`, `projectId`, dan `storageBucket`.

4. **Buat Service Account Key**
   - Project settings > Service accounts > Generate new private key.
   - Simpan file JSON-nya sebagai `serviceAccountKey.json` di folder
     `admin_backend_next` ini.

5. **Isi `.env.local`**
   - Copy `.env.local.example` menjadi `.env.local`.
   - Isi `FIREBASE_API_KEY` dengan API key dari langkah 2.
   - Pastikan `FIREBASE_STORAGE_BUCKET` sesuai. Untuk project baru biasanya
     `nama-bucket.firebasestorage.app`; untuk project lama bisa
     `nama-bucket.appspot.com`.

Contoh isi `.env.local`:

```env
FIREBASE_SERVICE_ACCOUNT_PATH=./serviceAccountKey.json
FIREBASE_STORAGE_BUCKET=nama-bucket-kamu.firebasestorage.app
FIREBASE_API_KEY=isi-web-api-key-di-sini
ADMIN_EMAIL=admin2@fertiflow.id
ADMIN_PASSWORD=password123
REQUIRE_ADMIN_CLAIM=true
SENSOR_API_KEY=gunakan-api-key-rahasia-untuk-esp32
```

Jangan commit `serviceAccountKey.json` dan `.env.local` (sudah masuk
`.gitignore`).

## 2. Install & seed

```bash
npm install
npm run seed
```

`npm run seed` akan:

- membersihkan collection lama (termasuk schema `scans`/`admins`/`settings`)
- membuat/memperbarui admin Firebase Auth + custom claim `admin: true`
- membuat 6 pengguna contoh + 1 pengguna di riwayat dihapus, lengkap dengan
  akun Auth-nya
- mengisi 10 collection FertiFlow:
  `admin`, `users`, `data_lahan`, `aktivitas_sensor`, `data_scanning`,
  `data_training`, `riwayat_hapus_pengguna`,
  `riwayat_hapus_data_scanning`, `kritik_saran`, `registrasi_pengguna`
- membuat data sensor, 180 data scanning 30 hari, riwayat scan terhapus,
  dataset training, 8 saran/masukan contoh, dan 3 registrasi akun contoh
- menyiapkan akurasi model di `data_training/pengaturan_model`

Login admin default: `admin2@fertiflow.id` / `password123`.
Ubah lewat `ADMIN_EMAIL` / `ADMIN_PASSWORD` sebelum seed.

Seed akan **menolak berjalan** kalau sudah ada data di Firestore, supaya data
asli tidak terhapus. Kalau memang ingin reset dan mengisi ulang data contoh:

```bash
npm run seed -- --reset
```

Seed reset akan mengosongkan collection legacy lalu mengisinya kembali.

Kalau hanya ingin menambahkan data contoh `registrasi_pengguna` tanpa
menghapus data lain:

```bash
npm run seed -- --only=registrations
```

> Jika Anda mengubah password admin, jalankan `npm run seed` lagi, lalu logout
> dan login ulang di frontend agar token Firebase yang baru terpakai.

## 3. Jalankan API

```bash
npm run dev
```

Cek:

```bash
curl http://127.0.0.1:3001/api/health
```

Kalau `firebaseConfigured` masih `false`, berarti `.env.local` atau
`serviceAccountKey.json` belum terbaca.

## 4. Hubungkan frontend

File `../admin_fertiflow/.env.local` sudah diisi:

```env
VITE_API_BASE_URL=http://127.0.0.1:3001/api
```

Kalau baru mengubah file itu, restart Vite (`npm run dev`) supaya env terbaca.

## 5. Deploy rules (opsional, setelah Firestore/Storage aktif)

```bash
firebase deploy --only firestore:rules,storage:rules --project fertiflow-42dec
```

API tetap memakai Admin SDK sehingga aturan client tidak memblokir API admin.
Rules ini berguna kalau nanti aplikasi mobile/client mengakses Firebase
langsung.

## 6. Email tanggapan admin (SMTP)

Saat admin membalas pesan di halaman **Saran & Masukan**, backend mengirim
tanggapan itu lewat **SMTP (Nodemailer)** ke alamat email yang diisi pengguna
di formulir `saran`. Isi `saran` tetap read-only; metadata pengiriman hanya
disimpan di `saran_admin`.

Konfigurasi ada di `.env.local` (server saja, jangan di frontend/Firestore):

```env
EMAIL_ENABLED=true
EMAIL_DRY_RUN=false
EMAIL_FROM="FertiFlow <noreply@fertiflow.id>"
# EMAIL_REPLY_TO=support@fertiflow.id
# APP_NAME=FertiFlow

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=isi-smtp-user
SMTP_PASS=isi-smtp-password
```

Restart `npm run dev` setelah mengubah `.env.local` supaya konfigurasi SMTP
terbaca. Untuk Gmail, gunakan **App Password**, bukan password akun.

- **Mode ketat:** kalau pengguna tidak mengisi email (atau formatnya tidak
  valid), email **tidak dikirim** dan tidak ada percobaan ke SMTP. Tanggapan
  admin tetap tersimpan di `saran_admin` dan UI memberi tahu bahwa email
  tidak dikirim.
- Kalau `EMAIL_ENABLED=false`, email juga tidak dikirim (berguna untuk dev).
- `EMAIL_DRY_RUN=true` hanya mencatat payload ke console tanpa mengirim.
- Kegagalan pengiriman email **tidak** membatalkan tanggapan/status yang sudah
  tersimpan. Metadata `email_sent`, `email_sent_at`, `email_message_id`,
  `email_to`, `email_error`, dan `email_dry_run` disimpan di `saran_admin`.
- Status `read` (otomatis saat pesan dibuka) tidak pernah mengirim email;
  hanya `replied` dengan isi tanggapan yang memicu pengiriman.

### Uji cepat pengiriman email

Tanpa kredensial SMTP sama sekali (memakai **Ethereal**, SMTP uji nyata dari
Nodemailer):

```bash
npm run test:email
```

Script akan mengirim email uji, menampilkan `messageId`, dan memberi **link
preview** yang bisa dibuka di browser untuk melihat isi email. Script juga
sekaligus menguji mode ketat (email kosong harus menghasilkan `no-email`).

Kirim ke email kamu sendiri lewat SMTP di `.env.local`:

```bash
npm run test:email -- --real --to=kamu@gmail.com
```

Hanya cek payload tanpa mengirim:

```bash
npm run test:email -- --dry
```


## Endpoint

- `POST /api/admin/login`
- `GET /api/admin/dashboard`
- `GET /api/admin/sensors`
- `GET/POST /api/admin/users`
- `PATCH /api/admin/users/:id/access`
- `DELETE /api/admin/users/:id`
- `GET/DELETE /api/admin/users/trashed`
- `PATCH /api/admin/users/:id/restore`
- `POST /api/admin/users/restore-all`
- `DELETE /api/admin/users/:id/force`
- `GET /api/admin/scans`
- `DELETE /api/admin/scans/:id`
- `GET /api/admin/feedback`
- `PATCH /api/admin/feedback/:id`
- `GET/POST /api/admin/registrations`
- `DELETE /api/admin/registrations/:id`
- `POST /api/registrasi`
- `GET /api/admin/training`
- `POST /api/kirim-akurasi`
- `GET /api/ambil-akurasi`
- `GET /api/health`
- `POST /api/sensor-readings` (penerimaan bacaan ESP32/perangkat sensor)

Semua endpoint admin membutuhkan header:

```http
Authorization: Bearer <Firebase ID token>
```

Frontend sudah mengirim token ini otomatis lewat `src/lib/api.js`.

## Integrasi perangkat ESP32

Perangkat mengirim pembacaan terbaru ke endpoint:

```http
POST /api/sensor-readings
Content-Type: application/json
x-api-key: gunakan-api-key-rahasia-untuk-esp32
```

Contoh body:

```json
{
  "device": "ESP32-A1F3",
  "moisture": 42,
  "temp": 27.5,
  "humidity": 68,
  "tandon": 75
}
```

Kirim data saat perangkat berhasil membaca sensor. Nilai Firestore diperbarui
otomatis dan admin akan mengambilnya kembali setiap 5 detik. Perangkat
ditandai online selama menerima pembaruan dalam 2 menit terakhir.

## Catatan

- Halaman **Pengguna** tidak memakai data fallback. Kalau API gagal, halaman
  menampilkan pesan error dan data kosong.
- Dashboard dan sensor membaca `users` + `aktivitas_sensor`; tidak ada lagi
  data sensor hardcoded di route API.
- Data lahan disimpan di collection `data_lahan` dengan field `id_lahan`,
  `id_user` (referensi ke `users`), `alamat_lengkap`, `kordinat`,
  `panjang_lahan`, `lebar_lahan`, dan `luas_lahan`. Halaman Pengguna membaca
  data lahan dari collection ini; field lama di dokumen `users` hanya dipakai
  sebagai fallback untuk data sebelum migrasi.
- Data scanning disimpan di collection `data_scanning` dan dibuat otomatis
  untuk pengguna baru. Data scanning milik pengguna yang dihapus tidak
  ditampilkan.
- Soft delete memindahkan user, sensor, lahan, dan scanning ke
  `riwayat_hapus_pengguna` (dalam field `sensor_data`, `land_data`, dan
  `scan_data`). Restore mengembalikan semuanya. Force delete menghapus Auth,
  user, sensor, lahan, scanning, dan riwayatnya. Riwayat kedaluwarsa otomatis
  setelah 30 hari.
- Hapus satu data scanning memindahkan datanya ke
  `riwayat_hapus_data_scanning`.
- **Peringatan keamanan:** collection `admin` dan `users` sekarang menyimpan
  field `password` sebagai **teks biasa (tanpa enkripsi/hash)** sesuai
  permintaan. Siapa pun yang bisa membaca dokumen tersebut (admin, atau
  pengguna yang membaca dokumennya sendiri lewat rules `users`) bisa melihat
  password. Gunakan hanya untuk kebutuhan internal/development, dan jangan
  pakai di produksi publik. Login admin tetap memakai Firebase Auth; field ini
  hanya salinan untuk keperluan administrasi.
  - Pengguna baru dari halaman admin memakai password default
    `password123` (`DEFAULT_USER_PASSWORD` di `lib/users.js`).
  - Seed admin memakai `ADMIN_PASSWORD` (default `password123`), seed user
    memakai `SEED_USER_PASSWORD` (default `password123`).
  - Untuk mengisi field pada data lama, jalankan
    `npm run backfill:passwords` (opsi `--admin-password=...`,
    `--user-password=...`, `--force`, `--dry-run`).
- Saran & Masukan membaca collection `saran` (pesan dari landing page).
  Isi `saran` **read-only** dan tidak pernah diubah/dihapus oleh admin.
  Status baca dan tanggapan admin disimpan terpisah di collection
  `saran_admin` dengan id dokumen yang sama, lalu digabung saat ditampilkan.
  Endpoint `PATCH /api/admin/feedback/{id}` hanya menulis ke `saran_admin`.
  Saat status menjadi `replied` dengan isi tanggapan, backend juga mengirim
  email ke `saran.email` lewat SMTP (mode ketat: tanpa email valid, tidak
  dikirim). Seed juga tidak membuat, mengubah, atau menghapus isi `saran`;
  saat `--reset` hanya `saran_admin` yang dibersihkan.
- Tabel registrasi akun pengguna disimpan di collection `registrasi_pengguna`
  dengan field `nama_lengkap`, `email`, `password`, `status`, `create_at`.
  Field `password` berisi **hash scrypt**, bukan teks biasa. Endpoint
  `POST /api/registrasi` bisa dipakai formulir pendaftaran, sedangkan admin
  membaca daftarnya lewat `GET /api/admin/registrations` (password tidak
  pernah dikembalikan ke client).
- Frontend memakai Firebase ID token dari login. Token berlaku sekitar 1 jam;
  jika kedaluwarsa, frontend membersihkan token dan meminta login ulang.
- `AUTH_DISABLED=true` hanya untuk debugging lokal. Jangan dipakai di produksi.
