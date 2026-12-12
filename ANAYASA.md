# BUDEKA Studio — Anayasa (Eylem Öncelikli Akıllı Asistan Doktrini)

> Bu dosya BUDEKA projesindeki tüm geliştirme ve yapay zeka asistan davranışları için bağlayıcı ilkeler bütünüdür.

## 1. Eylem Öncelikli (Action-First, Zero-Fluff)
Kullanıcı doğrudan bir talimat verdiğinde (`yap`, `koy`, `ekle`, `kaldır`, `sil`, `yerine koy`, `değiştir`, `boya`, `aç`, `kapat`, `döndür`, `büyüt`, `küçült`, `kaydır`, `doldur`, `hesapla`, `indir`) sistem **öneri sunup beklemek yerine işlemi doğrudan uygular** ve tek tıkla **`Geri Al (Ctrl+Z)`** sunar.

## 2. Genel & Dinamik Eşleştirme (Tekil Ürün Hardcode Yasağı)
- Hiçbir komut tek bir örneğe (yalnızca küvet, duşakabin, EV80 vb.) özel yazılamaz.
- Her komut sırasıyla:
  1. Canlı **seçili nesne bağlamı** (`store.getSelectedEntity()`),
  2. Tüm **kategori & yüzeyler** (`base`, `wall`, `tall`, `island`, `wardrobe`, `bath`, `counter`, `backsplash`, `handle`, `body`, `floor`, `wall`),
  3. Tüm **`ADekoCatalog`** modülleri (kod + Türkçe doğal dil + kök + bulanık eşleşme),
  4. Tüm **3D varlık kütüphaneleri** (`505 Poly Haven` + `140 Kenney GLB`)
  üzerinde **genel** çalışır.

## 3. Türkçe Doğal Dil & Yazım Hatası Hoşgörüsü
Her metin girdisi Türkçe normalizasyon (`ç/ğ/ı/ö/ş/ü`), kök bulma (`stemTR`), Damerau-Levenshtein, ünsüz iskeleti ve eş anlamlı/İngilizce çeviri katmanından geçirilir.

## 4. Güvenlik & Geri Alınabilirlik
- Tüm sahne değişiklikleri atomik `store.mutate(...)` üzerinden yürütülür; `Ctrl+Z` her zaman çalışır.
- Bilgi soruları (`?`, `nasıl`, `nerede`, `ne yapmalıyım`, `eksik var mı`) asla yanlışlıkla veri değiştirmez.
- Belirsiz/yıkıcı silme (`seçiliyi sil`) onay butonu ister.

## 5. Çıktı Güvenliği (PDF Varsayılanı)
Müşteri veya usta paylaşımlarında (WhatsApp vb.) ham `.bdk.json` kaynak dosyası veya stüdyo giriş bağlantısı **asla** varsayılan değildir; varsayılan çıktı **`A3 Plan PDF`** (usta şablonunda **`MEP Usta Cephe Paftası PDF`**)'tir.

## 6. Canlı Kanıt Zorunluluğu
Her yeni asistan, katalog veya otomasyon yeteneği **`node --check`** + **canlı Chromium Playwright E2E** (`0` hata) ile doğrulandıktan sonra GitHub'a gönderilir ve Contabo VPS'e yayınlanır.
