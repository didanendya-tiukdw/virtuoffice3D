# VirtuOffice3D Three.js - Modular 13 Levels

Prototype FPS + WebXR berdasarkan storyboard **VirtuOffice: Hari Pertamamu**.

## Perubahan arsitektur versi 3

Versi ini menggunakan konsep **1 task = 1 level = 1 script independen**.

Tidak ada lagi fungsi `buildLevel01()` sampai `buildLevel13()` yang dikumpulkan di satu `main.js`.
Setiap level memiliki file JavaScript sendiri:

```text
src/
├── main.js                  # core engine + sequential level router
└── levels/
    ├── index.js             # registry urutan level
    ├── level01.js           # Task 01 - Realistic
    ├── level02.js           # Task 02 - Realistic
    ├── level03.js           # Task 03 - Investigative
    ├── level04.js           # Task 04 - Investigative
    ├── level05.js           # Task 05 - Artistic
    ├── level06.js           # Task 06 - Artistic
    ├── level07.js           # Task 07 - Social
    ├── level08.js           # Task 08 - Social
    ├── level09.js           # Task 09 - Enterprising
    ├── level10.js           # Task 10 - Enterprising
    ├── level11.js           # Task 11 - Conventional
    ├── level12.js           # Task 12 - Conventional
    └── level13.js           # RIASEC report and session menu
```

`main.js` hanya menyediakan fungsi umum seperti:

- Three.js renderer dan camera
- FPS movement
- WebXR controller
- interaction raycast
- reusable object helper
- behavior log
- scoring
- perpindahan level
- laporan RIASEC dan menu sesi

Isi task, object placement, NPC, objective, error condition, dan kondisi selesai berada di file level masing-masing.

## Urutan permainan

```text
level01.js
    ↓ completeLevel()
level02.js
    ↓
level03.js
    ↓
...
    ↓
level12.js
    ↓
level13.js - RIASEC report wall
    ↓
Download Behavior Log / Kembali ke Menu Utama
```

Pemain tidak dapat memilih level dari UI normal. Alur permainan dimulai dari Level 1 dan dilanjutkan secara berurutan sampai Level 13. Level 13 menampilkan grafik RIASEC pada panel besar seukuran dinding di ruang kantor.

## Menjalankan prototype

Pasang dependency dan jalankan development server:

```bash
npm install
npm run dev
```

Buka:

```text
http://localhost:5173
```

Prototype menggunakan Vite dan import map Three.js dari CDN, sehingga koneksi internet diperlukan untuk memuat library Three.js.

## Kontrol Desktop

- `WASD` : bergerak
- Mouse : melihat
- `Shift` : bergerak lebih cepat
- `E` : interaksi
- `ESC` : melepas pointer lock

## VR

Gunakan tombol **ENTER VR** pada browser/headset yang mendukung WebXR.

- Head tracking untuk melihat
- Ray putih dari controller untuk memilih objek
- Trigger untuk interaksi
- Thumbstick kiri untuk bergerak
- Thumbstick kanan untuk berputar

Untuk headset standalone, gunakan HTTPS atau localhost sesuai persyaratan WebXR browser yang digunakan. Laporan RIASEC tersedia sebagai Level 13 di dalam ruang kantor VR, bukan hanya sebagai panel HTML desktop.

### Pico 4

1. Jalankan server dari folder proyek dengan `npm run dev -- --host 0.0.0.0`.
2. Buka `http://<IP-komputer>:5173` di browser Pico 4. `localhost` pada headset berarti headset itu sendiri, bukan komputer pengembang.
3. Pastikan browser Pico memiliki izin motion/controller dan tekan **ENTER VR**.
4. Arahkan ray controller ke objek tugas lalu tekan trigger. Jika controller tidak terdeteksi, gunakan browser Pico terbaru dan pastikan halaman dibuka melalui HTTPS atau koneksi lokal yang diizinkan.

## Menguji satu level secara mandiri

Mode ini hanya untuk developer, bukan alur partisipan penelitian.

Gunakan skema URL berikut:

```text
?level=<nomor-level>
```

Contoh `?level=8` langsung membuka Level 8. Bentuk ringkas `?level8` juga didukung.

Contoh:

```text
http://localhost:5173/?level=5
```

Halaman akan langsung memuat `level05.js`. Setelah selesai, permainan tetap dilanjutkan ke level berikutnya sampai Level 13.

Contoh lain:

```text
?level=1
?level=2
...
?level=12
?level=13
```

Ini memudahkan pengembangan setiap level tanpa harus selalu memainkan seluruh task sebelumnya.

## Behavior log

Tombol **DOWNLOAD BEHAVIOR LOG** pada HUD desktop maupun panel menu Level 13 menghasilkan CSV yang menyimpan antara lain:

- level index
- nama level
- kategori RIASEC
- nama file script level
- interaction target
- sub-step
- task error
- completion time
- outcome
- score delta

Kolom `script` memungkinkan setiap data perilaku ditelusuri kembali ke level script yang menghasilkan event tersebut.

## Catatan penelitian

Scoring RIASEC pada prototype ini masih berupa demonstrasi mekanik gameplay. Nilai tersebut belum merupakan instrumen psikometrik yang tervalidasi. Behavior log lebih sesuai digunakan sebagai fondasi untuk pengembangan variabel observasional dan model analisis pada tahap penelitian berikutnya.

## Halaman Judul / Player Entry

Versi ini menambahkan halaman awal independen di:

```text
src/title-screen.js
```

Halaman tersebut menampilkan judul **VirtuOffice - Hari Pertamamu**, meminta nama pemain, dan menyediakan tombol **Mainkan**. Level belum dimuat sebelum pemain menekan tombol tersebut. Nama pemain diteruskan ke core engine dan disimpan pada kolom `player_name` di behavior log CSV.

Alur aplikasi:

```text
title-screen.js
      ↓
input nama + Mainkan
      ↓
main.js / router
      ↓
level01.js → level02.js → ... → level12.js → level13.js → menu sesi
```

## Visual & Interaction Update v5

Versi ini menambahkan peningkatan lingkungan dan karakter pada rangkaian 13 level:

- Collider meja memakai collision proxy khusus dan pengujian circle-vs-AABB pada bidang XZ. Collider tidak lagi dipengaruhi label atau monitor yang ditempel ke meja.
- NPC memakai rig sederhana (kepala, torso, tangan, kaki). Atasan memakai animasi `boss` yang hanya bergerak ringan, sedangkan Raka, Mira, dan Dimas memakai jalur `patrol` pendek agar lingkungan terasa hidup tanpa mengubah objective.
- Objek tugas tidak lagi dibedakan terutama dari warna. Tersedia geometri khusus untuk file folder, printer, kabel/port, console button, botol air, smartphone, tanaman, bingkai, figur, kardus, kursi kantor, kabinet, tempat sampah, dan lampu berdiri.
- Tembok dan lingkungan mendapat wall trim, panel dekoratif, jam dinding, rug, ceiling beam, dan accent strip. Seluruh dekorasi tersebut non-interactable.
- Level tetap independen pada `src/levels/level01.js` sampai `level13.js`.
- Level 08 menggunakan ruang arsip kantor: bundle dokumen diletakkan di atas meja dan hanya dapat dipindahkan setelah pemain berbicara dengan NPC.
- Level 10 menyediakan komputer dengan layar kuning menyala dan smartphone dengan layar hijau pada meja yang sama.
- Level 13 menyediakan panel laporan RIASEC berukuran dinding, meja kantor, kabinet, serta tombol interaktif untuk mengunduh behavior log atau kembali ke menu utama.
- Level 02 menggunakan bentuk kabel dan konektor yang berbeda untuk power dan HDMI.

### NPC behavior

`setNpcBehavior(npc, { type: 'boss' })` digunakan untuk gerak ringan di tempat.

`setNpcBehavior(npc, { type: 'patrol', points: [[x1,z1], [x2,z2], ...] })` digunakan untuk NPC yang berjalan bolak-balik pada area terbatas.

## Interaction dan alur akhir

Version 6 adds a surface-aware `placeOnDesk()` helper so task objects that logically belong on a workstation are physically aligned with the desk surface. Level 07 also introduces a pantry/office split: the water bottle is collected from a modeled pantry, while the moving NPC remains in an office workstation area.

Level 13 menjadi ruang laporan akhir. Grafik RIASEC dihitung dari skor enam kategori selama permainan dan ditampilkan pada panel dinding. Pemain dapat memilih **DOWNLOAD BEHAVIOR LOG** untuk mengunduh CSV atau **KELUAR KE MENU UTAMA** untuk mengakhiri sesi dan kembali ke halaman awal.

## v7 - Menu visual dan audio

Versi v7 menambahkan `src/audio.js` untuk BGM dan contextual sound effects berbasis Web Audio API. Tidak diperlukan file MP3/WAV eksternal.

Halaman awal pada `src/title-screen.js` sekarang memiliki tombol **Mainkan** dan **Keluar**, serta ilustrasi office-life dekoratif berbasis SVG. BGM mulai setelah interaksi pengguna pertama karena browser modern mencegah autoplay audio sebelum user gesture.

Selama bermain tersedia tombol `AUDIO ON/OFF` pada HUD. Semua interaksi desktop dan WebXR melewati audio mapping yang sama sehingga SFX tetap konsisten antara kedua mode.

## v8 - Aset 3D QA Office & Office Workers

Objek kantor dan NPC sekarang memakai model 3D dari paket Unity **QA Office** (furnitur, properti meja, modul lantai/dinding/plafon) dan **Office workers - city characters pack** (NPC). Model dikonversi ke GLB dan disimpan di `public/models/office/` (30 model) dan `public/models/npc/` (6 karakter), sekitar 10 MB total.

- `src/assets.js` memuat semua model sekali saat halaman judul tampil (`preloadAssets()`); level dibangun setelah model siap. Jika sebuah model gagal dimuat, fungsi bantu otomatis kembali ke geometri prosedural lama.
- Nama dan parameter fungsi bantu di `main.js` (`desk`, `monitor`, `npc`, `printer`, dst.) tidak berubah, jadi file level tidak perlu disesuaikan. `monitor()` tetap mengembalikan mesh layar dan `smartphone().children[1]` tetap layar ponsel, karena level mengganti material keduanya.
- `monitor(parent, x, z, { peripherals: false })` menghilangkan keyboard/mouse (dipakai level 04 karena map ada di depan monitor).
- Pemeran NPC diatur di `NPC_LOOKS` pada `main.js` (Pak Saka = `man_5`, Raka = `man_8`, Mira = `woman_10`, Senior = `man_12`, Junior = `woman_13`, Dimas = `man_9`). `npc(name, ..., { model: 'man_3' })` memilih karakter lain.
- Karakter tidak membawa animasi, jadi gerak idle/boss/patrol dihitung langsung pada tulang rig (`buildBoneRig`). Raycast memakai collider kotak NPC, bukan mesh karakter, agar tetap ringan di VR.

### Mengonversi ulang aset

Folder `asset3D/` berisi FBX sumber dan tetap dikecualikan dari Git. GLB runtime pada `public/models/` harus disertakan saat deploy agar model 3D tampil; pastikan lisensi paket Unity memperbolehkan redistribusi file GLB tersebut. Jika folder itu tidak tersedia, game tetap berjalan menggunakan bentuk prosedural.

### Deploy ke Vercel

Hubungkan repository GitHub ke Vercel. Vercel mendeteksi Vite secara otomatis; gunakan `npm run build` sebagai build command dan `dist` sebagai output directory. Sertakan file proyek (`index.html`, `src/`, `package.json`, dan `package-lock.json`) beserta aset runtime:

- `bgm/Corporate.mp3`
- `img/` (logo dan ilustrasi yang diimpor oleh aplikasi)
- `public/models/office/*.glb` dan `public/models/npc/*.glb` untuk tampilan model 3D lengkap

Folder `asset3D/` tidak diperlukan untuk build/deploy dan tetap di-ignore. Jika model GLB tidak disertakan, aplikasi menggunakan geometri prosedural sebagai fallback. Hindari mengunggah file yang lisensinya tidak mengizinkan distribusi publik.

Konverter berjalan di browser (three.js `FBXLoader` → `GLTFExporter`), membaca warna/transparansi/emission dari material Unity, memperkecil tekstur, dan menulis GLB ke `public/models/`:

```powershell
npx vite --config tools/convert/vite.config.js
```

Buka `http://localhost:5199/?set=props&mode=export` untuk objek kantor, atau `?set=characters&mode=preview` untuk melihat ke-28 karakter lalu `?set=characters&mode=export&only=man_5,woman_10` untuk mengekspor. Lokasi proyek Unity bisa diganti lewat variabel lingkungan `UNITY_ASSETS`. Daftar model di `tools/convert/convert.js` harus sama dengan `OFFICE_MODELS` / `NPC_MODELS` di `src/assets.js`.
