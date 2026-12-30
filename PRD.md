# APEX RACING — Product Requirements Document (PRD)

**Dokumen:** PRD utama proyek  
**Versi:** 1.0  
**Tanggal:** 28 Desember 2026  
**Status:** Dalam pengembangan — fondasi kendaraan dan input Phase 2.6 tersedia; validasi perangkat nyata belum dilakukan.

---

## 1. Ringkasan Produk

**APEX RACING** adalah game balap mobil Formula 3D berbasis browser yang ditujukan untuk laptop, desktop/PC, dan perangkat Android. Game dibangun dengan Three.js dan Vite, menggunakan cannon-es untuk simulasi fisika kendaraan, nipplejs untuk joystick sentuh, serta postprocessing untuk efek visual.

Tujuan produk adalah menghasilkan game balap Formula bergaya simulasi-arcade: kendaraan terasa responsif dan konsisten, lintasan dapat dimainkan, balapan memiliki lawan AI, dan pengalaman kontrol menyesuaikan perangkat yang digunakan.

Game menggunakan nama tim, pembalap, mobil, dan sirkuit fiktif. Jangan menggunakan logo, merek, desain berlisensi, atau aset resmi Formula 1 tanpa izin.

**Tagline:** Every Corner. Every Second. Every Victory.

## 2. Visi dan Tujuan

### Visi

Membangun game balap Formula 3D yang bisa dimainkan melalui browser tanpa instalasi game native, dengan kontrol yang sesuai untuk touchscreen, keyboard, dan gamepad.

### Tujuan utama

1. Memiliki satu basis kode untuk Android, laptop, dan PC.
2. Menghasilkan mobil Formula yang bisa dikendalikan secara konsisten melalui beberapa perangkat input.
3. Membangun sirkuit 3D dengan batas lintasan dan collision yang dapat diandalkan.
4. Menambahkan sistem lap, checkpoint, balapan, dan AI secara bertahap.
5. Menjaga performa dan kestabilan, khususnya pada perangkat Android kelas menengah.
6. Mengembangkan proyek dalam fase kecil yang dapat diuji dan dikembalikan bila terjadi regresi.

## 3. Target Platform dan Kontrol

| Platform | Input utama | Input tambahan |
|---|---|---|
| Android phone | Joystick sentuh + tombol gas/rem | Gamepad bila browser/perangkat mendukung |
| Android tablet | Joystick sentuh + tombol gas/rem | Keyboard atau gamepad eksternal |
| Laptop | Keyboard | Touchscreen dan gamepad |
| Desktop/PC | Keyboard | Gamepad |

### 3.1 Model input terpadu

Semua perangkat input harus menghasilkan bentuk data yang sama sebelum diteruskan ke kendaraan:

```js
{
  steer: -1.0,   // kiri -1, netral 0, kanan +1
  throttle: 0.0, // 0 sampai 1
  brake: 0.0,    // 0 sampai 1
  handbrake: 0.0 // 0 sampai 1
}
```

Ketentuan:
- Hanya ada satu jalur input akhir menuju controller kendaraan.
- Keyboard, gamepad, dan touchscreen tidak boleh membuat implementasi fisika kendaraan terpisah.
- Konflik antarperangkat harus ditangani dengan kebijakan sumber input yang jelas; jangan menjumlahkan input berlawanan tanpa alasan desain yang terdokumentasi.
- Input harus kembali netral saat tombol/joystick dilepas, jendela kehilangan fokus, tab disembunyikan, pointer dibatalkan, atau perangkat input terputus.
- Tampilkan sumber input aktif bila hal itu membantu pengguna memahami kontrol yang sedang digunakan.

### 3.2 Keyboard

Kontrol default:
- W / Arrow Up: gas.
- S / Arrow Down: rem.
- A / Arrow Left: belok kiri.
- D / Arrow Right: belok kanan.
- Space: handbrake, jika tersedia dan aman untuk model fisika.
- R: reset kendaraan.

Keyboard harus tetap dapat digunakan pada laptop touchscreen dan tablet dengan keyboard eksternal.

### 3.3 Touchscreen

Kontrol default:
- Joystick kiri: steering analog.
- Tombol kanan: throttle.
- Tombol kanan: brake.
- Tombol reset.

Gunakan nipplejs yang sudah menjadi dependency. Pastikan pointer release/cancel, pergantian aplikasi, rotasi layar, dan kehilangan fokus tidak meninggalkan input dalam keadaan aktif. Cegah scroll halaman yang tidak disengaja saat pemain menggunakan kontrol.

### 3.4 Gamepad — diimplementasi

Dukungan Gamepad API browser telah diimplementasi (`src/controls/createGamepad.js`) dan terhubung ke bentuk input terpadu yang sama yang digunakan keyboard dan touchscreen. Gamepad tidak lagi merupakan target fase depan; fitur ini selesai dan diuji dengan unit test.

Pemetaan awal yang dapat dikonfigurasi:
- Left stick X: steering.
- Right trigger: throttle.
- Left trigger: brake.
- Tombol yang dapat dikonfigurasi: handbrake dan reset.

Persyaratan:
- Deadzone yang dapat diatur.
- Normalisasi analog trigger dan axis.
- Deteksi koneksi dan diskoneksi.
- Fallback yang jelas ke keyboard.
- Jangan mengasumsikan seluruh controller mempunyai mapping identik.
- Sediakan konfigurasi mapping atau cara memilih profil controller.

## 4. Ruang Lingkup Produk

### 4.1 Dalam cakupan

- Game balap 3D berbasis browser.
- Mobil Formula dengan kontrol dan fisika kendaraan.
- Kamera chase pihak ketiga; cockpit camera dapat menjadi fitur lanjutan.
- Sirkuit tertutup dengan aspal, kerb, rumput, gravel/runoff, dan barrier.
- Start/finish line, checkpoint, validasi lap, dan HUD.
- AI lawan.
- Mode permainan: Time Trial, Grand Prix, dan Career sebagai target roadmap.
- Pengaturan kontrol dan kualitas grafis.
- Optimasi untuk perangkat mobile dan desktop.

### 4.2 Di luar cakupan saat ini

- Multiplayer online real-time.
- Ekonomi/microtransaction dan monetisasi.
- Lisensi resmi Formula 1, tim, pembalap, atau sirkuit nyata.
- Fisika motorsport profesional yang diklaim identik dengan mobil Formula 1 asli.
- Banyak sirkuit sebelum satu sirkuit pertama terbukti stabil dan playable.

## 5. Status Proyek Saat Ini — Berdasarkan ZIP Phase 2.6

ZIP terbaru yang menjadi dasar dokumen ini adalah `apex-racing (2).zip`. Struktur dan file di dalamnya menunjukkan proyek berada pada fondasi Phase 2.6, bukan Phase 2.7.

### 5.1 Teknologi dan versi

| Teknologi | Versi / peran |
|---|---|
| Three.js | 0.185.1 — rendering 3D |
| Vite | ^8.4.6 — dev server dan build |
| cannon-es | 0.20.0 — fisika dan RaycastVehicle |
| nipplejs | 1.0.4 — joystick sentuh |
| postprocessing | 6.39.6 — efek visual |
| Node.js | ^20.19.0 atau >=22.12.0 menurut package.json |

Jangan menaikkan versi Three.js tanpa memeriksa kompatibilitas peer dependency postprocessing.

### 5.2 Struktur source yang ada

| Lokasi | Tanggung jawab yang terlihat dari struktur proyek |
|---|---|
| `src/main.js` | Entry point dan perakitan aplikasi |
| `src/core/Loop.js` | Game/render loop |
| `src/rendering/` | Renderer dan chase camera |
| `src/physics/` | Cannon world dan fixed-step simulation |
| `src/vehicles/` | FormulaCar, konfigurasi, dan visual kendaraan |
| `src/controls/` | Input keyboard/touch, joystick, touch-mode detection |
| `src/ui/` | HUD dan touch controls |
| `src/tracks/` | Sirkuit lengkap (data, visual, fisika) dengan checkpoint, kerb, barrier, dan atmosfer tier-gated |
| `src/race/` | Race session, flags, lap tracker, tyre, ERS, damage, aero, championship, game modes |
| `src/effects/` | Composer postprocessing |
| `test/` | Unit dan browser tests |
| `docs/` | Audit dan laporan fase |

### 5.3 Fitur yang sudah ada pada Phase 2.6

- Mobil Formula procedural yang dapat dikendarai pada sirkuit lengkap (bukan hanya test pad).
- Three.js + cannon-es RaycastVehicle, fixed physics timestep 120 Hz dengan render interpolation.
- Sirkuit tertutup dengan aspal, kerb, rumput, gravel/runoff, barrier, dan atmosfer tier-gated (grandstand, pit building, timing tower, skyline).
- Sistem checkpoint, validasi lap, dan HUD.
- Keyboard, joystick sentuh nipplejs, dan Gamepad API (semua berbentuk input terpadu yang sama).
- AI lawan dengan racing line, hindaran, blokir, dan pemulihan tertunda; urutan rival deterministik per seed.
- Mode permainan: Time Trial dan Grand Prix (1/3/5/9/11 AI); Career sebagai roadmap placeholder.
- HUD dasar: speed, gear, RPM, throttle, brake, steering. Chase camera.
- Start lights, layar timing LED, broadcast intro, dan audio prosedural.
- Pelepasan input ketika blur/page hide/visibility change/orientation change, serta mekanisme cleanup listener.
- Test otomatis untuk input, touch mode, fisika, AI, atmosfer, dan race session (118/118 lulus).
- Vite production build dan 4 tier kualitas grafis.

### 5.4 Hasil pengujian yang dilaporkan

Dokumentasi `docs/APEX_RACING_PHASE2_6.md` melaporkan:
- `npm test`: 19/19.
- `npm run build`: berhasil.
- `npm run test:browser`: 67/67.

Angka di atas adalah hasil yang **dilaporkan oleh dokumentasi proyek**. Belum boleh dianggap sebagai hasil verifikasi independen oleh agent baru sampai agent menjalankan ulang perintah tersebut dari clean install.

Browser test membutuhkan Python 3, Playwright, dan Chromium terpisah dari npm dependencies. Pada Windows, dokumentasi menyebut `python test/browser.py` dapat digunakan jika `python3` tidak tersedia.

### 5.5 Hal yang belum terbukti atau belum selesai

- Belum ada pengujian pada perangkat Android fisik.
- Belum ada pengukuran FPS perangkat nyata.
- Belum ada pengujian handling oleh pemain pada laptop/PC fisik yang tercatat.
- Gears masih disimulasikan.
- Marker posts belum memiliki collision.
- Mobil dan lingkungan masih banyak menggunakan procedural geometry/placeholder.
- Touchscreen laptop memiliki perilaku deteksi yang masih perlu divalidasi pada perangkat sebenarnya.
- Career masih roadmap placeholder (belum diimplementasi).

### 5.6 Parameter kendaraan yang pernah dilaporkan

Hasil tuning yang dicatat selama Phase 2 dan 2.5:
- 0–100 km/h sekitar 2,8 detik.
- Pengereman 195–0 km/h berubah dari sekitar 42 m menjadi sekitar 66 m setelah brake force diturunkan.
- `brakeMu = 1.6` disebut sebagai pilihan tuning, bukan data resmi Formula 1.

Jangan mengubah parameter fisika hanya untuk mengejar angka tanpa menguji dampaknya. Jangan menyebut simulasi ini sebagai fisika Formula 1 realistis tanpa data valid dan metodologi pengujian.

## 6. Arsitektur dan Aturan Teknis

### 6.1 Alur simulasi yang diharapkan

1. Input perangkat menghasilkan input ternormalisasi.
2. Controller kendaraan mengubah input menjadi gaya/aksi kendaraan.
3. cannon-es berjalan pada fixed timestep 120 Hz.
4. Sistem race membaca posisi dan status kendaraan.
5. Rendering menginterpolasi hasil simulasi.
6. HUD menampilkan telemetry.

### 6.2 Aturan arsitektur

- Pertahankan satu physics engine: cannon-es.
- Pertahankan satu implementasi controller kendaraan utama.
- Jangan membuat sistem fisika kedua untuk gamepad atau AI.
- AI harus mengirim bentuk input yang sama dengan pemain.
- Pisahkan track geometry, collision geometry, visual props, dan checkpoint logic.
- Gunakan fixed timestep untuk simulasi fisika; jangan mengikat kestabilan fisika pada frame rate rendering.
- Hindari alokasi object/array berulang yang tidak perlu di setiap frame.
- Bersihkan event listener, pointer, joystick, dan resource GPU saat komponen dihancurkan.
- Jangan mengintegrasikan seluruh source repository referensi jika dependency npm sudah mencukupi.
- Jangan memakai asset/model/tekstur yang lisensinya atau asalnya tidak jelas.

### 6.3 Collision dan track

Catatan teknis dari audit proyek:
- cannon-es Trimesh memiliki keterbatasan collision terhadap bentuk tertentu; jangan menganggap chassis berbentuk box akan bertabrakan dengan semua dinding Trimesh.
- Gunakan collision shapes yang kompatibel dan diuji, misalnya box barriers untuk pembatas lintasan.
- Pisahkan collision sederhana dari mesh visual yang kompleks bila perlu untuk performa.
- Pastikan collision track tidak membuat kendaraan tersangkut atau menembus barrier.

## 7. Roadmap dan Milestone

Urutan berikut merupakan rencana produk terkini. Jika file dokumentasi lama memiliki urutan fase yang berbeda, agent harus mengidentifikasi perbedaan tersebut dan mengikuti PRD ini setelah mendapat persetujuan pengguna.

### Phase 2.7 — Multi-Platform Control System

**Tujuan:** menyelesaikan kontrol lintas perangkat sebelum membuat sirkuit penuh.

Deliverables:
- Browser Gamepad API.
- Axis/trigger normalization dan deadzone.
- Deteksi koneksi/diskoneksi gamepad.
- Konfigurasi mapping controller.
- Input source selection/priority yang deterministik.
- Pengaturan steering sensitivity dan deadzone.
- Tes keyboard, touch, gamepad, input switching, dan reset.

Acceptance criteria:
- Ketiga sumber input menghasilkan bentuk input yang sama.
- Input yang dilepas kembali netral.
- Controller disconnect tidak meninggalkan throttle/steering aktif.
- Input konflik tidak menghasilkan steering tak terduga.
- Tes otomatis lulus dan build berhasil.
- Pengujian hardware dicatat terpisah; simulasi browser bukan bukti tes gamepad fisik.

### Phase 3 — Circuit & Collision System

**Tujuan:** membuat satu sirkuit tertutup yang benar-benar bisa dimainkan.

Deliverables:
- Spline-based track geometry.
- Asphalt, grass, kerb, gravel/runoff.
- Barrier collision yang kompatibel dengan cannon-es.
- Track boundaries.
- Start/finish line dan checkpoint.
- Chase camera tuning untuk tikungan.
- Trackside structures/grandstands sederhana.
- Test untuk track generation, barrier collision, checkpoint order, dan lap validation.

Acceptance criteria:
- Mobil dapat menyelesaikan satu putaran penuh.
- Tidak dapat melewati barrier dengan mudah atau menembus permukaan lintasan.
- Checkpoint harus dilewati sesuai urutan sebelum lap dianggap valid.
- Reset kendaraan tidak merusak state lintasan.
- Build dan tes otomatis lulus.
- Performa perangkat nyata diukur terpisah.

### Phase 4 — Race Rules, Lap & HUD

- Countdown start.
- Lap counter dan lap timer.
- Validasi lap.
- Posisi pemain dan hasil Time Trial.
- Pause/restart dan hasil sesi.

### Phase 5 — AI Opponents

- Mulai dengan jumlah lawan sedikit (misalnya 3–5), bukan langsung grid besar.
- Racing line, look-ahead steering, speed target, braking point.
- AI menggunakan input interface yang sama dengan player.
- Uji tabrakan, overtaking sederhana, dan kestabilan performa.

### Phase 6 — Game Modes

- Time Trial.
- Grand Prix.
- Career sebagai milestone lanjutan setelah loop balapan inti stabil.

### Phase 7 — Visual, Audio & Feedback

- Efek visual melalui postprocessing dengan quality tiers.
- Audio mesin, ban, collision, dan UI.
- Efek visual harus dapat diturunkan/dimatikan pada perangkat mobile.

### Phase 8 — Optimization & Release Readiness

- Profiling Android dan Windows.
- Pengaturan kualitas grafis.
- Optimasi draw calls, geometry, texture, shadows, dan effects.
- Loading/error states.
- Third-party notices untuk lisensi dependency.
- Uji kompatibilitas browser.

## 8. Persyaratan Non-Fungsional

### Performa

- Target desain: 60 FPS pada desktop/PC yang memadai.
- Target minimum desain: 30 FPS pada Android kelas menengah sebagai sasaran pengujian, bukan jaminan.
- Sediakan quality presets dan fallback untuk perangkat lemah.
- Hindari efek berat seperti SSAO, depth of field, dan god rays pada preset mobile kecuali profiling membuktikan layak.
- Jangan mengklaim FPS perangkat nyata tanpa pengukuran aktual.

### Stabilitas

- Tidak ada error JavaScript yang tidak tertangani selama alur gameplay utama.
- Tidak ada input yang tertahan setelah kehilangan fokus atau device disconnect.
- Physics simulation harus stabil pada frame rate render yang bervariasi.
- Reset harus mengembalikan kendaraan ke state yang valid.

### Usability

- HUD dapat dibaca pada layar kecil.
- Kontrol sentuh tidak menutupi informasi penting.
- Kontrol desktop mudah dipelajari.
- Pengguna dapat mengetahui perangkat input aktif.
- Pengaturan kontrol mempunyai nilai default dan reset-to-default.

### Compatibility

- Browser modern berbasis Chromium menjadi target awal.
- Gunakan fitur browser seperti Gamepad API hanya dengan feature detection dan fallback.
- Jangan mengasumsikan semua browser atau gamepad memiliki implementasi identik.

## 9. Testing Strategy dan Definition of Done

Setiap fase wajib mempunyai:

1. Unit tests untuk logika murni.
2. Integration/browser tests untuk alur aplikasi yang relevan.
3. Production build yang berhasil.
4. Catatan hasil tes aktual, termasuk kegagalan.
5. Manual checklist untuk perangkat fisik bila fitur melibatkan hardware.
6. Daftar file berubah dan known limitations.
7. ZIP proyek terbaru atau checkpoint Git yang jelas.

**Pisahkan tiga kategori bukti:**
- Automated unit/integration tests.
- Simulated/headless browser tests.
- Real-device manual tests.

Jangan menyamakan salah satu kategori dengan kategori lainnya.

Sebuah fase tidak boleh dinyatakan selesai jika tes yang diwajibkan gagal atau hasilnya belum tersedia. Jika tes tidak dapat dijalankan karena dependency/environment, laporkan hambatan tersebut secara eksplisit dan jangan mengarang hasil.

## 10. Instruksi Kerja untuk Antigravity / Coding Agent

Agent yang mengambil alih proyek harus mengikuti urutan ini:

### Langkah pertama — audit read-only

1. Baca PRD ini, README, semua dokumen fase, `package.json`, source, dan test.
2. Periksa status Git dan perubahan yang belum di-commit.
3. Identifikasi fase aktual dari implementasi, bukan hanya nama file.
4. Jalankan atau siapkan instruksi untuk install, test, dan build.
5. Laporkan fitur selesai, belum selesai, bug, risiko, dan ketidaksesuaian dokumentasi.
6. Jangan mengedit source sebelum pengguna menyetujui audit dan task berikutnya.

### Aturan implementasi

- Jangan rebuild dari nol.
- Jangan menghapus fitur yang sudah bekerja.
- Jangan mengganti stack atau major dependency tanpa alasan kompatibilitas yang kuat dan persetujuan pengguna.
- Buat perubahan sekecil mungkin dan per fase.
- Sebelum perubahan besar, jelaskan file yang akan disentuh dan risiko regresinya.
- Jangan mengklaim test lulus jika belum benar-benar menjalankan test.
- Jangan mengklaim hardware support hanya dari simulasi browser.
- Setelah perubahan, jalankan test relevan dan build.
- Buat ringkasan perubahan, hasil test, known issues, dan langkah manual.
- Berhenti pada akhir fase dan tunggu persetujuan pengguna; jangan otomatis melanjutkan fase berikutnya.

### Perintah dasar proyek

```bash
npm install
npm run dev
npm test
npm run build
```

Browser tests (perlu Python 3, Playwright, dan Chromium):

```bash
pip install playwright
playwright install chromium
npm run test:browser
```

Di Windows, bila script `python3` tidak ditemukan:

```powershell
python test/browser.py
```

## 11. Risiko Utama

| Risiko | Dampak | Mitigasi |
|---|---|---|
| Agent mengubah fisika saat menambah input | Handling rusak/regresi | Pisahkan input dan physics; tes regresi |
| Gamepad mapping berbeda antar-controller | Kontrol tidak konsisten | Mapping config, deadzone, calibration |
| Touch release hilang saat app switch | Gas/steering tertahan | Clear input pada blur, visibility, pointercancel, disconnect |
| Trimesh collision tidak sesuai | Mobil menembus barrier | Collision shape sederhana dan tes fisik |
| Efek visual berat | FPS turun di Android | Quality tiers, profiling, fallback |
| Headless test dianggap tes hardware | Bug nyata terlewat | Pisahkan laporan tes otomatis dan real device |
| Asset tanpa lisensi jelas | Risiko distribusi | Asset original/procedural atau lisensi terverifikasi |
| Terlalu banyak fitur sekaligus | Sulit debug dan konteks agent habis | Milestone kecil, checkpoint Git, satu fase per sesi |

## 12. Keputusan Produk yang Belum Final

Hal-hal berikut harus diputuskan sebelum milestone terkait dibangun:
- Apakah cockpit camera masuk versi awal atau ditunda.
- Jumlah AI lawan untuk versi pertama.
- Apakah Career Mode wajib untuk rilis pertama.
- Apakah gamepad mapping menyediakan profil Xbox/PlayStation/generic atau konfigurasi manual saja.
- Target browser minimum dan perangkat Android minimum.
- Sirkuit pertama akan sepenuhnya fiktif atau terinspirasi layout umum tanpa menyalin desain berhak cipta.

Agent tidak boleh mengarang keputusan produk tersebut. Ajukan pertanyaan hanya saat keputusan itu benar-benar diperlukan untuk melanjutkan milestone.

---

## Lampiran A — Referensi Proyek yang Sudah Ada

- `README.md`
- `docs/AUDIT.md`
- `docs/PHASE2.md`
- `docs/APEX_RACING_PHASE2_5.md`
- `docs/APEX_RACING_PHASE2_6.md`
- `src/vehicles/FormulaCar.js`
- `src/vehicles/config.js`
- `src/controls/createInput.js`
- `src/controls/createJoystick.js`
- `src/controls/touchMode.js`
- `src/ui/TouchControls.js`
- `src/ui/Hud.js`
- `src/physics/createWorld.js`
- `src/physics/createStepper.js`
- `test/physics.test.mjs`
- `test/input.test.mjs`
- `test/touchMode.test.mjs`
- `test/browser.py`

## Lampiran B — Definisi Selesai Produk

APEX RACING versi awal dapat dianggap siap untuk rilis terbatas ketika:
- Pemain dapat menyelesaikan balapan penuh di minimal satu sirkuit.
- Keyboard, touchscreen, dan gamepad (jika dinyatakan sebagai fitur rilis) telah diuji pada perangkat nyata yang sesuai.
- Lap/checkpoint/race result bekerja konsisten.
- Tidak ada blocker collision atau input yang diketahui.
- Build produksi berhasil.
- Performa telah diukur pada perangkat target dan preset kualitas disesuaikan.
- Lisensi dependency dan aset didokumentasikan.
- Instruksi menjalankan dan known limitations tersedia.
