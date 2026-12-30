# APEX RACING — Art Direction Sheet (fictional, original)

**Date:** 2026-12-30  
**Tier:** fictional coastal modern GP circuit — "CIRCUIT 01"  
**Constraint:** all teams, cars, liveries, drivers, circuits, sponsors fictional. No licensed F1 assets, logos, liveries, names, or audio.

## 1. Lokasi dan iklim
- Wilayah pesisir fiktif, iklim tropis lembap, udara bersih, cahaya siang hujung siang ke sore.
- Circuit dibangun di sebelah pantai dengan bangunan pelabuhan dan perkebunan di latar belakang; tidak mencampur biome pencakar langit, hutan tropis, gurun, dan pegunungan dalam satu lokasi.

## 2. Waktu dan cuaca
- Siang hari, cerah, sedikit awan. Cuaca dinamis (hujan) ditunda sampai budget performa terukur (Stage 6).
- Pencahayaan: satu directional light (matahari), hemisphere fill seimbang, contact shadow untuk grounding, fog berbasis jarak.

## 3. Palet warna
| Peran | Warna |
|---|---|
| Asphalt utama | `#2b2d30` (kegelapan, roughness tinggi) |
| Garis balap yang karet | `#1a1c1e` lebih gelap, lebih halus |
| Kerb | `#e1062c` + `#f1f5f9` (merah/putih tim bernyali) |
| Gravel/runoff | `#b8a98a` / `#9c8e71` |
| Rumput | `#3a5f3c` variasi hue halus |
| Barrier/Tecpro | merah/putih, biru/putih, kecokelatan |
| Grandstand beton | `#d9e0e6` dengan seam dan kotor halus |
| Skyline bangunan jauh | `#1e293b`, `#263244`, `#16202e` (silhouet gelap) |
| Langit zenith | `#2d68a6`, horizon `#c2d8ea`, ground `#3b4d3f` |
| Lampu balap (rem) | `#ff1a2b`, tidak boleh meledak seperti api kecuali rusak parah |

## 4. Material utama
- Asphalt dengan roughness/normal detail, patching halus, variasi kotak/minyak halus; tidak ada tekstur merek.
- Kerb dengan edge wear, perbedaan material cat.
- Rumput variasi hue/roughness tanpa beban GPU tinggi.
- Beton/barrier dengan seam, kotor, bekas benturan halus.
- Pagar logam/rails specular terkendali.
- Kaca bangunan reflectance yang sesuai.
- Clearcoat body mobil tidak overexposed.

## 5. Silhouet skyline dan landmark
- 16 gedung rendah poligon di lingkaran luar batas circuit (skyline layer), tidak menutupi tampilan balap.
- Landmark per sektor: jembatan pelantar, pagar tangkapan, papan rem, tim marshal, tiruan tumpukan ban, LED layar timing, menara timing, gedung pit 10 bay.
- Setiap sektor punya identitas visual sehingga pemain tahu lokasi.

## 6. Bahasa vegetasi
- Beberapa bentuk/ukuran/warna, pengelompokan alami, jarak yang masuk akal.
- Tidak ada prop mengapung, clipping, interseksi, pola berulang, atau pemakaian objek acak.
- Instancing untuk prop berulang; merge geometri statis bila masuk akal; LOD/culling untuk objek jauh.

## 7. Arsitektur grandstand/pit
- Grandstand: struktur penyangga, tingkat/row, rail, kursi, crowd shader/instancing (bukan satu tekstur strip berulang dekat).
- Gedung pit/garasi: 10 bay berwarna tim fiktif, fasad dan layout yang credible, jendela, atap, signage, skala manusia.
- Jembatan/papan punya tiang/penyangga dan collision bila diperlukan.

## 8. Kepadatan dan komposisi scene
- Hindari skyline berulang deretan kubus identik.
- Tidak memenuhi semua ruang objek: ritme visual, ruang kosong sengaja, focal points, track readability tetap jelas.
- Landmark terlihat dari kamera chase dan tidak menghalangi pandangan balap.

## 9. Treatment kabut/horizon
- Fog berbasis jarak dan horizon, tidak menyelimuti seluruh arena.
- Horizon sengaja dirancang (skyline layer), tidak bergantung pada plane hijau raksasa.
- Tidak ada bloom sebagai pengganti material/pencahayaan yang benar.

## 10. Target mood dan komposisi kamera
- Mood: profesional, bersih, berlapis, berkelanjutan.
- Kamera chase: landmark tidak menghalangi, track terbaca jelas, kedalangan berlapis (foreground kerb/pagar → midground grandstand/pit → background skyline → horizon).

## 11. Perbedaan menurut tier kualitas
| Fitur | Low | Medium | High | Ultra |
|---|---|---|---|---|
| Skyline | off | on | on | on |
| Crowd cluster/canvas LED | off | on | on | on |
| Catch fence/papan rem/tim marshal | off | on | on | on |
| Bay garasi/glas hospitality | off | on | on | on |
| Bayangan | off | off | 1024² | 2048² |
| Composer (SMAA/vignette) | off | on | on | on |
| Bloom/glow/haze/god rays | off | off | off | on |

## 12. Apa yang TIDAK dibangun saat ini (YAGNI / Devil's Advocate)
- Cuaca dinamis, refleksi basah, grip basah (belum ada budget performa dan coupling fisika-ban).
- Bloom/glow untuk menutupi geometri buruk (dilarang).
- Aset/merk berlisensi F1 (dilarang).
- Multi-circuit, Career, multiplayer online (di luar lingkup).
- Rewrite `src/main.js` (dilarang kecuali audit membuktikan kebutuhan).
