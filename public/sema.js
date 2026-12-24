// Kutu kataloğu ve doğrulayıcı. Hem tarayıcı hem sunucu bu dosyayı kullanır:
// LLM'in ürettiği hiçbir şey buradan geçmeden ekrana çizilmez.

export const RENKLER = ['mavi', 'yesil', 'mercan', 'sari', 'mor', 'beyaz']
export const KONUMLAR = ['ust-sol', 'ust-orta', 'ust-sag', 'alt-sol', 'alt-orta', 'alt-sag']
export const ISLEMLER = ['ekle', 'guncelle', 'sil', 'sor', 'reddet']
export const EN_COK_KUTU = 30

export class SemaHatasi extends Error {}

const hata = m => { throw new SemaHatasi(m) }

function metin(v, ad, enCok) {
  if (typeof v !== 'string' || !v.trim()) hata(`${ad} boş olamaz`)
  return v.trim().slice(0, enCok)
}

function liste(v, ad, enAz, enCok) {
  if (!Array.isArray(v) || v.length < enAz) hata(`${ad} en az ${enAz} öğe içermeli`)
  return v.slice(0, enCok)
}

function tamsayi(v, ad, enAz, enCok) {
  if (!Number.isFinite(v)) hata(`${ad} sayı olmalı`)
  return Math.min(enCok, Math.max(enAz, Math.round(v)))
}

function httpAdresi(v) {
  let u
  try { u = new URL(v) } catch { hata('link adresi geçersiz') }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') hata('yalnızca http/https linkleri kabul edilir')
  return u.href
}

function yerelTarih(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?$/.test(v)) hata('tarih YYYY-AA-GGTSS:DD biçiminde olmalı')
  // Date, 31 Şubat'ı 3 Mart'a kaydırır; UTC'de geri yazıp karşılaştırmak bunu yakalar.
  const d = new Date(`${v.slice(0, 16)}:00Z`)
  if (Number.isNaN(+d) || d.toISOString().slice(0, 16) !== v.slice(0, 16)) hata('böyle bir tarih yok')
  return v.slice(0, 16)
}

function saatDilimi(v) {
  try { new Intl.DateTimeFormat('tr', { timeZone: metin(v, 'saat dilimi', 60) }) } catch { hata('saat dilimi tanınmıyor') }
  return v.trim()
}

// Her tür yalnızca kendi alanlarını taşır; fazladan gelen alanlar düşer.
const TURLER = {
  note: k => ({ text: metin(k.text, 'not metni', 1000) }),
  todo: k => ({ items: liste(k.items, 'yapılacaklar', 1, 20).map(m => ({ text: metin(m?.text, 'madde', 140), done: m.done === true })) }),
  countdown: k => ({ target: yerelTarih(k.target), progress: k.progress === true }),
  clock: k => ({ timezone: saatDilimi(k.timezone) }),
  weather: k => ({ city: metin(k.city, 'şehir', 80), days: tamsayi(k.days ?? 1, 'gün sayısı', 1, 7) }),
  link: k => ({ links: liste(k.links, 'linkler', 1, 12).map(l => ({ name: metin(l?.name, 'link adı', 60), url: httpAdresi(l.url) })) }),
  chart: k => ({
    kind: k.kind === 'line' ? 'line' : 'bar',
    unit: typeof k.unit === 'string' ? k.unit.trim().slice(0, 12) : '',
    data: liste(k.data, 'grafik verisi', 2, 12).map(d => ({
      label: metin(d?.label, 'etiket', 24),
      value: Number.isFinite(d.value) ? d.value : hata('grafik değeri sayı olmalı'),
    })),
  }),
}
export const TUR_ADLARI = Object.keys(TURLER)

/** Ham kutuyu temizler; uymuyorsa SemaHatasi fırlatır. */
export function kutuDogrula(k) {
  if (!k || typeof k !== 'object') hata('kutu yok')
  if (!Object.hasOwn(TURLER, k.type)) hata(`bilinmeyen kutu türü: ${k.type}`)
  return {
    type: k.type,
    title: metin(k.title, 'başlık', 60),
    w: tamsayi(k.w, 'genişlik', 2, 12),
    h: tamsayi(k.h, 'yükseklik', 1, 8),
    color: RENKLER.includes(k.color) ? k.color : 'beyaz',
    ...TURLER[k.type](k),
  }
}

/** LLM cevabını doğrular. idler: tuvalde o an bulunan kutuların kimlikleri. */
export function kararDogrula(c, idler) {
  if (!c || !ISLEMLER.includes(c.action)) hata('bilinmeyen işlem')
  const message = typeof c.message === 'string' ? c.message.trim().slice(0, 240) : ''
  if (c.action === 'sor' || c.action === 'reddet') return { action: c.action, message: metin(message, 'mesaj', 240) }
  const karar = { action: c.action, message }
  if (c.action !== 'ekle') {
    if (!idler.includes(c.id)) hata('kutu bulunamadı')
    karar.id = c.id
  }
  if (c.action !== 'sil') {
    karar.widget = kutuDogrula(c.widget)
    if (KONUMLAR.includes(c.position)) karar.position = c.position
  }
  return karar
}
