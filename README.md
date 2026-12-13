# SIPAB Starter — React + Vite + Supabase

## Konfigurasi rancangan
- Hari belajar Senin–Jumat.
- Durasi JP 45 menit.
- Jumlah JP fleksibel per hari (contoh slot demo: 8, 9, 7, 8, 6).
- Dua istirahat per hari: simpan sebagai dua baris `time_slots` dengan `kind='break'`.
- Jenjang SD, SMP, SMA.
- Pengguna admin dan operator.

## Jalankan lokal
1. Instal Node.js LTS.
2. Ekstrak ZIP lalu jalankan `npm install`.
3. Salin `.env.example` menjadi `.env.local`.
4. Isi URL Supabase dan publishable/anon key.
5. Jalankan `npm run dev`; build produksi dengan `npm run build`.

## Supabase
Jalankan `supabase/schema.sql` pada SQL Editor di project Supabase baru. Setelah itu buat Auth user pertama, sekolah, profil dan membership admin melalui proses tepercaya. Kebijakan RLS perlu diuji dan proses bootstrap admin perlu diselesaikan sebelum dipakai.

## GitHub Pages
Frontend React/Vite dapat dibangun dan diterbitkan lewat GitHub Actions. Atur `base` pada Vite sesuai nama repository jika memakai project Pages. Simpan URL dan publishable/anon key sebagai GitHub Actions variables/secrets. Jangan pernah memasukkan service_role/secret key ke frontend.

## Batasan prototype
- Data UI masih data demo dalam memori browser.
- Koneksi Supabase belum dipakai untuk CRUD; tombol pada UI belum menyimpan data.
- Generator adalah backtracking dasar, bukan solver optimal dan belum memasukkan seluruh aturan preferensi/availability.
- Waktu slot demo hanya ilustrasi. Operator perlu mengatur jam mulai, jam selesai, serta dua waktu istirahat per hari.
- Exclusion constraints menjaga konflik pada jadwal berstatus published; jadwal draft tetap perlu divalidasi sebelum diterbitkan.
- Lakukan audit RLS, uji integritas lintas sekolah, autentikasi, backup dan uji penerbitan sebelum produksi.
