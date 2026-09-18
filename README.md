# VirtuOffice Three.js - Modular 12 Levels

Prototype FPS + WebXR berdasarkan storyboard **VirtuOffice: Hari Pertamamu**.

## Perubahan arsitektur versi 3

Versi ini menggunakan konsep **1 task = 1 level = 1 script independen**.

Tidak ada lagi fungsi `buildLevel01()` sampai `buildLevel12()` yang dikumpulkan di satu `main.js`.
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
    └── level12.js           # Task 12 - Conventional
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
- hasil RIASEC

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
RIASEC RESULT
```

Pemain tidak dapat memilih level dari UI normal. Alur permainan dimulai dari Level 1 dan dilanjutkan secara berurutan sampai Level 12.

## Menjalankan prototype

### Windows

Extract ZIP lalu jalankan:

```text
run_windows.bat
```

### macOS / Linux

```bash
chmod +x run_mac_linux.sh
./run_mac_linux.sh
```

Buka:

```text
http://localhost:8000
```

Prototype menggunakan Three.js dari CDN ketika dijalankan melalui `serve.py`, sehingga koneksi internet diperlukan untuk memuat library Three.js.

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

Untuk headset standalone, gunakan HTTPS atau localhost sesuai persyaratan WebXR browser yang digunakan.

### Pico 4

1. Jalankan server dari folder proyek, misalnya `python -m http.server 8000`.
2. Buka `http://<IP-komputer>:8000` di browser Pico 4. `localhost` pada headset berarti headset itu sendiri, bukan komputer pengembang.
3. Pastikan browser Pico memiliki izin motion/controller dan tekan **ENTER VR**.
4. Arahkan ray controller ke objek tugas lalu tekan trigger. Jika controller tidak terdeteksi, gunakan browser Pico terbaru dan pastikan halaman dibuka melalui HTTPS atau koneksi lokal yang diizinkan.

## Menguji satu level secara mandiri

Mode ini hanya untuk developer, bukan alur partisipan penelitian.

Contoh:

```text
http://localhost:8000/?level=5
```

Halaman akan langsung memuat `level05.js`. Setelah selesai, permainan tetap dilanjutkan ke Level 6, 7, dan seterusnya.

Contoh lain:

```text
?level=1
?level=2
...
?level=12
```

Ini memudahkan pengembangan setiap level tanpa harus selalu memainkan seluruh task sebelumnya.

## Behavior log

Tombol **DOWNLOAD BEHAVIOR LOG** menghasilkan CSV yang menyimpan antara lain:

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
level01.js → level02.js → ... → level12.js → hasil
```

## Visual & Interaction Update v5

Versi ini menambahkan peningkatan lingkungan dan karakter tanpa mengubah urutan 12 level:

- Collider meja memakai collision proxy khusus dan pengujian circle-vs-AABB pada bidang XZ. Collider tidak lagi dipengaruhi label atau monitor yang ditempel ke meja.
- NPC memakai rig sederhana (kepala, torso, tangan, kaki). Atasan memakai animasi `boss` yang hanya bergerak ringan, sedangkan Raka, Mira, dan Dimas memakai jalur `patrol` pendek agar lingkungan terasa hidup tanpa mengubah objective.
- Objek tugas tidak lagi dibedakan terutama dari warna. Tersedia geometri khusus untuk file folder, printer, kabel/port, console button, botol air, smartphone, tanaman, bingkai, figur, kardus, kursi kantor, kabinet, tempat sampah, dan lampu berdiri.
- Tembok dan lingkungan mendapat wall trim, panel dekoratif, jam dinding, rug, ceiling beam, dan accent strip. Seluruh dekorasi tersebut non-interactable.
- Level tetap independen pada `src/levels/level01.js` sampai `level12.js`.

### NPC behavior

`setNpcBehavior(npc, { type: 'boss' })` digunakan untuk gerak ringan di tempat.

`setNpcBehavior(npc, { type: 'patrol', points: [[x1,z1], [x2,z2], ...] })` digunakan untuk NPC yang berjalan bolak-balik pada area terbatas.

## v6 interaction and end-flow update

Version 6 adds a surface-aware `placeOnDesk()` helper so task objects that logically belong on a workstation are physically aligned with the desk surface. Level 07 also introduces a pantry/office split: the water bottle is collected from a modeled pantry, while the moving NPC remains in an office workstation area.

At the end of Level 12, the career report shows the participant name entered on the title screen. Pressing **Tutup** opens a post-game menu with **Main Lagi** and **Keluar**. Main Lagi clears the previous session and returns to the title screen for a new participant/session.

## v7 - Menu visual dan audio

Versi v7 menambahkan `src/audio.js` untuk BGM dan contextual sound effects berbasis Web Audio API. Tidak diperlukan file MP3/WAV eksternal.

Halaman awal pada `src/title-screen.js` sekarang memiliki tombol **Mainkan** dan **Keluar**, serta ilustrasi office-life dekoratif berbasis SVG. BGM mulai setelah interaksi pengguna pertama karena browser modern mencegah autoplay audio sebelum user gesture.

Selama bermain tersedia tombol `AUDIO ON/OFF` pada HUD. Semua interaksi desktop dan WebXR melewati audio mapping yang sama sehingga SFX tetap konsisten antara kedua mode.
