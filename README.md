# Repotools

Repotools adalah toolkit web statis (tanpa backend) untuk bekerja dengan repository GitHub langsung dari browser:

- **Login GitHub + pemilih repository** — tempel personal access token, Repotools memverifikasi akun lewat `GET /user`, menampilkan daftar repository milik/kolaborasi/org kamu, lalu kamu tinggal klik repo yang diinginkan.
- **Mode 2 · Link repo** — fallback untuk menghubungkan repository lewat URL (`https://github.com/user/repo`, `user/repo`, atau link `/tree/branch`) + token.
- **Guest mode otomatis** — jika daftar repository dari akun gagal dimuat, kosong, atau repo yang dipilih gagal dihubungkan, Repotools otomatis pindah ke Mode 2 sebagai guest: token login tetap dipakai di memori dan semua fitur deploy/upload/BlueCode tetap berjalan.
- **Deploy atomik** — upload file/folder (drag & drop atau tombol), folder tujuan, pola abaikan, pilih per-file, pesan commit, lalu push lewat Git Data API (blob → tree → commit → ref) dalam satu commit. File lain di repo tidak terhapus.
- **BlueCode** — editor kode di browser dengan explorer, tab, autosave `localStorage`, template contoh, impor file teks, dan tombol **Kirim ke Deploy**.
- **Repotools Terminal** — terminal berbasis xterm.js dengan dua mode:
  - **Sandbox** (default): shell simulasi di browser dengan virtual filesystem, `pkg update/install/uninstall`, `init`, `proot-distro install/login`, `apk`, dan perintah Unix dasar. Status disimpan di `localStorage`.
  - **Termux asli (ttyd)**: klien WebSocket protokol ttyd. Jika kamu menjalankan `ttyd` di Termux/Android/Linux, terminal ini terhubung ke shell nyata dan `pkg`, `proot-distro`, `init`, dan perintah lain benar-benar dieksekusi di perangkat tersebut.
- **UI Indonesia** dengan tema biru/hitam responsif, diagnostik kegagalan deploy, dan panel progres.

## Menjalankan lokal

```bash
cd repotools
python3 -m http.server 8080
# buka http://localhost:8080/
```

Tidak ada proses build. Semua file statis.

## Login GitHub: token, bukan OAuth

Agar tetap 100% statis dan aman tanpa server:

- Login memakai **personal access token** yang diverifikasi ke `https://api.github.com/user`.
- Token **hanya disimpan di memori** (`state.token`, `state.loginToken`, `state.pendingToken`) dan tidak pernah ditulis ke `localStorage`, `sessionStorage`, cookie, atau URL. Token dihapus dari input setelah dipakai. Saat halaman ditutup, sesi hilang.
- OAuth authorization-code flow tidak dipakai karena rahasia client tidak boleh ada di situs statis. OAuth device flow dari browser juga terhalang CORS GitHub (endpoint `github.com/login/*` tidak mengirim header CORS).
- Token lama dari versi sebelumnya (`repodrop.token`, `repodrop.remember`, dst.) dibersihkan otomatis saat boot.

Izin token yang disarankan:

- **Classic token:** scope `repo` (atau `public_repo` untuk repo publik saja).
- **Fine-grained token:** izin **Contents: Read and write** dan pilih repository yang dituju. Untuk daftar repo dari akun, fine-grained token hanya melihat repo yang diizinkan.

## Mode 1, Mode 2, dan guest fallback

1. **Mode 1 — Login GitHub.** Buka tab *Login GitHub*, tempel token, klik *Masuk dengan GitHub*. Daftar repo akun dimuat (paginasi 100 per halaman + *Muat lebih banyak*). Cari repo lalu klik untuk terhubung.
2. **Mode 2 — Link repo.** Buka tab *Link repo* atau klik *Langsung pakai Mode 2*. Tempel link repo + token, lalu *Hubungkan repository*.
3. **Guest fallback otomatis.** Jika `/user/repos` gagal, akun tidak punya repo yang bisa dipilih, atau pemilihan repo gagal, UI otomatis membuka Mode 2 dengan catatan penyebabnya; token login dipakai otomatis (tanpa ditampilkan) sehingga cukup menempel link repo. Tombol *Hapus token* tersedia jika ingin memasukkan token lain.

## Terminal: batas dan mode nyata

Shell seperti Termux tidak bisa dijalankan penuh di dalam halaman web statis. Karena itu Repotools menyediakan dua jalur yang jujur:

- **Sandbox** — semua perintah (`pkg`, `init`, `proot-distro`, `apk`, `ls`, `cat`, `echo`, `mkdir`, `rm`, dll.) disimulasikan terhadap virtual filesystem browser. Banner di terminal dan output `termux-info` secara eksplisit menyebut mode ini sebagai simulasi, bukan Termux asli.
- **Termux asli via ttyd** — jalankan di Termux:

  ```bash
  pkg install ttyd
  ttyd -W -p 7681 bash
  ```

  Lalu di Repotools klik **Terminal → Termux asli**, masukkan `ws://127.0.0.1:7681/ws` (atau `http://IP:7681`, otomatis diubah ke WebSocket), dan hubungkan. Flag `-W` wajib agar input bisa dikirim. Perintah yang kamu ketik dijalankan oleh shell asli di perangkat itu, termasuk `pkg` dan `proot-distro`.

  Catatan: halaman HTTPS tidak bisa membuka `ws://` ke host non-lokal (mixed content). Gunakan reverse proxy dengan `wss://`, atau buka Repotools lewat `http://localhost` untuk koneksi lokal. CSP Repotools mengizinkan `ws:` dan `wss:` hanya untuk fitur ini.

## Keamanan

- CSP ketat: `default-src 'self'`, `script-src 'self'`, `style-src 'self'`, `img-src 'self' data: https://avatars.githubusercontent.com`, `connect-src 'self' https://api.github.com ws: wss:`, `frame-src 'none'`, `form-action 'none'`.
- Font dan library (xterm.js + addon-fit) di-host sendiri di `fonts/` dan `vendor/` — tanpa CDN.
- URL GitHub dan avatar divalidasi sebelum dipakai (`safeGitHubHref`, `safeAvatarUrl`).
- Peringatan + blokir input token pada origin HTTP non-lokal; auto-upgrade ke HTTPS untuk `*.github.io`.
- Frame-busting untuk mencegah clickjacking.
- Tidak ada klaim verifikasi Google Safe Browsing.

## Struktur file

```
index.html               UI utama (login, Mode 2, deploy, BlueCode, terminal)
styles.css               Tema biru/hitam + komponen baru
app.js                   Auth repo picker, guest fallback, deploy, BlueCode
terminal.js              Terminal sandbox + klien ttyd
sw-cleanup.js            Pembersih service worker/cache versi lama
vendor/xterm.js          xterm.js 5.5.0 (lokal)
vendor/xterm-addon-fit.js
vendor/xterm.css
icons/                   Ikon PNG fallback avatar
fonts/                   Plus Jakarta Sans (lokal)
favicon.svg
.github/workflows/pages.yml
```

## Pengujian

Tes otomatis memakai Chrome headless via CDP dan mock `fetch` ke GitHub API (tidak ada token asli yang dipakai):

- boot halaman tanpa error,
- login → daftar repo → pilih repo → deploy atomik sukses,
- guest fallback otomatis saat daftar repo gagal,
- Mode 2 link + token,
- panel kegagalan (401/network/500),
- BlueCode desktop/mobile/autosave/kirim ke deploy,
- terminal sandbox (`pkg`, `init`, `proot-distro`) dan klien ttyd nyata terhadap server WebSocket mock protokol ttyd,
- pembersihan service worker/cache versi lama,
- banner keamanan HTTP.

Deploy nyata ke GitHub belum diuji tanpa token/repo pengguna; alur API diverifikasi lewat mock yang mengikuti kontrak GitHub REST API.

## Deploy ke GitHub Pages

Workflow `.github/workflows/pages.yml` sudah tersedia. Aktifkan **Settings → Pages → Source: GitHub Actions**, lalu push ke branch utama. Pastikan **Enforce HTTPS** aktif agar token dan koneksi terminal bekerja aman.
