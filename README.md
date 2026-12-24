# Boş Tuval

Bomboş başlayan, ne istediğini söyledikçe dolan kişisel web sayfası. "Final sınavıma geri sayım koy" dersin, kutun önizleme olarak gelir, "Saklayayım mı?" diye sorar. Evet dersen tuvaline sabitlenir.

- **Canlı:** https://bos-tuval.vercel.app
- **Demo videosu (YouTube):** https://youtu.be/_kZIMicCH1U

| Boş tuval | Önizleme ve onay |
|---|---|
| ![Boş tuval](docs/bos-tuval.png) | ![Önizleme](docs/onizleme.png) |

![Dört kutulu dolu tuval](docs/dolu-tuval.png)

## Neler yapabiliyor?

| # | Özellik | Nasıl? |
|---|---|---|
| Z1 | Giriş | Kullanıcı adıyla yerel oturum. Her ad kendi tuvalini görür. |
| Z2 | Boş tuval | İlk girişte hiç kutu yok, yalnızca istek çubuğu var. |
| Z3 | Niyetten kutu | Yazarak ya da sesle (Web Speech API, destekleyen tarayıcılarda). |
| Z4 | Onay | Öneri kesik çizgili gelir. Hayır denirse iz bırakmaz. "evet" ve "hayır" yazmak da yeter. |
| Z5 | Pin, taşı, boyutlandır | Sürükleyerek ya da "sağ üste taşı", "büyüt" diyerek. |
| Z6 | Düzenle ve sil | "Geri sayıma ilerleme çubuğu ekle", "hava durumunu sil". Çarpıyla silinen kutu geri alınabilir. |
| Z7 | Kalıcılık | `localStorage`. İçerik, yer ve boyut yenilemede ve yeniden girişte korunur. |
| Z8 | Canlı yayın | Vercel. |
| Z9 | Hata yönetimi | Kota, zaman aşımı, bozuk çıktı ve bağlantı kopmasında kısa bir mesaj çıkar. Tuval ve yazılan istek yerinde kalır. |

Ödevde istenenlere ek olarak:

- **Uydurmaz, sorar.** Tarihi verilmeyen sınavda "Ne zaman?" diye sorar, cevabı ilk istekle birleştirir.
- **Niyet geçmişi.** Her kutu hangi cümlelerden oluştuğunu hatırlar.
- **Telefon düzeni.** Yer ve boyut geniş ekran ve telefon için ayrı saklanır.

Kutu türleri: not, yapılacaklar, geri sayım, saat, hava durumu, link, grafik.

## Mimari

```mermaid
flowchart LR
  K[Kullanıcı niyeti] --> T[Tarayıcı]
  T -- "istek + tuval" --> V["/api/niyet (Vercel)"]
  V -- "JSON şemalı istek" --> G[Gemini Flash-Lite]
  G -- karar --> D{sema.js doğrular}
  D -- geçersiz --> H[Hata mesajı]
  D -- geçerli --> O[Önizleme: Saklayayım mı?]
  O -- Evet --> L[(localStorage)]
  O -- Hayır --> X[Eski hal]
```

**LLM üretmez, seçer.** Model HTML ya da kod yazmaz. `ekle`, `guncelle`, `sil`, `sor`, `reddet` işlemlerinden birini ve katalogdan bir kutu türünü seçip alanlarını doldurur:

```json
{ "action": "ekle", "message": "…", "widget": { "type": "countdown", "title": "Final", "target": "2027-01-15T09:00", "progress": true, "w": 4, "h": 2, "color": "mavi" } }
```

- [`public/sema.js`](public/sema.js): kutu kataloğu ve doğrulayıcı. Sunucu ve tarayıcı aynı dosyayı kullanır.
- [`lib/niyet.js`](lib/niyet.js): yönerge, Gemini çağrısı, hata çevirisi.
- [`api/niyet.js`](api/niyet.js): Vercel fonksiyonu ve hız sınırı.
- [`public/kutular.js`](public/kutular.js): kutu bileşenleri. Metinler yalnızca `textContent` ile yazılır.
- [`public/uygulama.js`](public/uygulama.js): tuval, önizleme, kalıcılık, oturum.

**Teknolojiler:** derleme adımı olmayan HTML/CSS/JavaScript, [gridstack.js](https://gridstackjs.com) 14, Gemini `gemini-3.5-flash-lite`, [Open-Meteo](https://open-meteo.com) (hava durumu, anahtarsız), Vercel Functions, Playwright.

**Güvenlik:** Gemini anahtarı yalnızca Vercel ortam değişkenindedir. Linklerde yalnızca `http` ve `https` kabul edilir, sayfada CSP başlığı vardır.

## Maliyet

Ölçülen ortalama istek: 867 girdi + 105 çıktı token.

- Ücretsiz katmanda **0 TL**. Proje bunu kullanıyor.
- Ücretli katmanda sorgu başına yaklaşık **0,0005 dolar** (1M token için 0,30 dolar girdi, 2,50 dolar çıktı; fiyatlar Aralık 2026'da ikincil kaynaklardan alındı).

## Kurulum

Node.js 22 veya üstü gerekir.

```bash
git clone https://github.com/yigittozdemirr/bos-tuval.git
cd bos-tuval
npm install
cp .env.example .env    # GEMINI_API_KEY değerini yaz
node --env-file=.env scripts/sunucu.js    # http://localhost:8030
```

Kendi Vercel hesabında yayınlamak için: `npx vercel env add GEMINI_API_KEY production`, sonra `npx vercel deploy --prod`.

## Testler

| Test | Komut | Sonuç (24 Aralık 2026) |
|---|---|---|
| Şema ve sunucu | `npm test` | 9/9 |
| Tarayıcı: Z1–Z7, Z9, XSS, telefon ve 3 ekran görüntüsü karşılaştırması | `npm run test:e2e` | 14/14 |
| Golden set, gerçek Gemini | `npm run eval` | 14/14 |

Tarayıcı testleri sahte LLM cevabı kullanır ve yüklü Microsoft Edge ile çalışır. Referans görüntüler Windows'ta alındı; başka işletim sisteminde yazı çizimi farklı olduğu için yenilenmeleri gerekir.

**Golden set** ([`test/golden.json`](test/golden.json)): 10 örnek niyet ile var olan tuval üzerinde 4 işlem (iyileştir, taşı, sil, reddet). Her cevapta şema, işlem, kutu türü ve tarih, şehir gibi kritik alanlar kontrol edilir.

- **Önce:** Şema düzdü ve türe özel alanlar isteğe bağlıydı. Model ilerleme çubuğunu ve grafik verisini boş bırakıyordu; kritik alanlarda sonuç 11/14 idi.
- **Sonra:** Her türün alanları zorunlu yapıldı, sonuç 14/14 oldu. Yönerge ve şema bu örneklere bakılarak düzeltildiği için bu sayı görülmemiş isteklerdeki başarıyı göstermez.

**Determinizm:** `temperature: 0`, sabit model ve sabit şema kullanılıyor. Aynı 14 istek iki kez gönderildi: iki turda da bütün kararlar ve kritik alanlar doğruydu, ama cevapların yalnızca 3'ü harfi harfine aynıydı. Değişen kısımlar mesaj, başlık ve renk. Bu yüzden testler metni değil, karar alanlarını karşılaştırıyor.

## Bilinen sınırlar

- Oturum şifresizdir ve tuval o tarayıcıda durur. Aynı bilgisayarı kullanan biri adını yazarak tuvalini açabilir; tuval başka cihaza taşınmaz.
- İstek ve tuvaldeki kutular kutu üretmek için Gemini'ye gider. Gizli bilgi yazılmamalı.
- Ücretsiz katmanda dakikada yaklaşık 15 istek sınırı var. Aşılırsa bir dakika beklemek gerekir.
- Bir istek tek kutu üretir.

## Lisans

MIT. `public/vendor` içindeki gridstack.js (MIT) ve Bricolage Grotesque (OFL) kendi lisanslarıyla gelir.
