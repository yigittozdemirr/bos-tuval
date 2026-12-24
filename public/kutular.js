// Kutu bileşenleri. Metinler yalnızca textContent ile yazılır, HTML hiç yorumlanmaz.

export function el(etiket, ozellik = {}, ...cocuklar) {
  const e = document.createElement(etiket)
  for (const [k, v] of Object.entries(ozellik)) k in e ? (e[k] = v) : e.setAttribute(k, v)
  e.append(...cocuklar)
  return e
}

const sayi = (v, birim = '') => v.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) + (birim && ` ${birim}`)

/** Saniyede bir yenilenen öğe; uygulama.js data-tik taşıyanların tik()'ini çağırır. */
function canli(e, tik) {
  e.dataset.tik = ''
  e.tik = tik
  tik()
  return e
}

function geriSayim(k) {
  const buyuk = el('p', { className: 'buyuk' })
  const alt = el('p', { className: 'alt' })
  const dolu = el('span')
  const cubuk = el('div', { className: 'cubuk', role: 'progressbar', 'aria-label': 'Geçen süre', 'aria-valuemin': 0, 'aria-valuemax': 100 }, dolu)
  const hedef = new Date(k.target)
  const tarih = el('p', { className: 'alt' }, hedef.toLocaleString('tr-TR', { dateStyle: 'long', timeStyle: 'short' }))
  return canli(el('div', { className: 'orta' }, buyuk, alt, ...(k.progress ? [cubuk] : []), tarih), () => {
    const sn = Math.max(0, Math.floor((hedef - Date.now()) / 1000))
    const gun = Math.floor(sn / 86400)
    const saat = [Math.floor(sn / 3600) % 24, Math.floor(sn / 60) % 60, sn % 60].map(n => String(n).padStart(2, '0')).join(':')
    buyuk.textContent = sn === 0 ? 'Vakit geldi' : gun ? `${gun} gün` : saat
    alt.textContent = gun ? saat : ''
    const toplam = hedef - k.olusturma
    const yuzde = toplam > 0 ? Math.min(100, Math.max(0, (Date.now() - k.olusturma) / toplam * 100)) : 100
    dolu.style.width = `${yuzde}%`
    cubuk.setAttribute('aria-valuenow', Math.round(yuzde))
  })
}

function saat(k) {
  const buyuk = el('p', { className: 'buyuk' })
  const alt = el('p', { className: 'alt' })
  return canli(el('div', { className: 'orta' }, buyuk, alt), () => {
    const simdi = new Date()
    buyuk.textContent = simdi.toLocaleTimeString('tr-TR', { timeZone: k.timezone, hour: '2-digit', minute: '2-digit', second: '2-digit' })
    alt.textContent = simdi.toLocaleDateString('tr-TR', { timeZone: k.timezone, weekday: 'long', day: 'numeric', month: 'long' })
  })
}

// WMO hava kodları -> [en büyük kod, açıklama, simge]
const HAVA = [
  [0, 'Açık', 'gunes'], [2, 'Parçalı bulutlu', 'parcali'], [3, 'Kapalı', 'bulut'], [48, 'Sisli', 'sis'],
  [57, 'Çisenti', 'yagmur'], [67, 'Yağmurlu', 'yagmur'], [77, 'Karlı', 'kar'], [82, 'Sağanak', 'yagmur'],
  [86, 'Kar sağanağı', 'kar'], [99, 'Fırtınalı', 'firtina'],
]
const BULUT = 'M7 17h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.6 3.8 3.8 0 0 0 7 17z'
const CIZIM = {
  gunes: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  parcali: `${BULUT}M16 3v1.500M21 5l-1 1M11 5l1 1`, bulut: BULUT, sis: 'M4 8h16M6 12h12M4 16h16',
  yagmur: `${BULUT}M9 20l-.5 2M13 20l-.5 2M17 20l-.5 2`, kar: `${BULUT}M9 21h.01M13 21h.01M17 21h.01`, firtina: `${BULUT}M13 18l-2 3h3l-2 2`,
}
const hava = kod => HAVA.find(([enBuyuk]) => kod <= enBuyuk) ?? HAVA.at(-1)

function svg(d) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  s.setAttribute('viewBox', '0 0 24 24')
  s.setAttribute('aria-hidden', 'true')
  const p = document.createElementNS(s.namespaceURI, 'path')
  p.setAttribute('d', d)
  s.append(p)
  return s
}

const havaBellek = new Map()
async function jsonAl(adres) {
  const r = await fetch(adres, { signal: AbortSignal.timeout(10_000) })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return r.json()
}

function havaGetir(sehir, gun) {
  const anahtar = `${sehir}|${gun}`
  const kayit = havaBellek.get(anahtar)
  if (kayit && Date.now() - kayit.zaman < 15 * 60_000) return kayit.soz
  const soz = (async () => {
    const yer = (await jsonAl(`https://geocoding-api.open-meteo.com/v1/search?count=1&language=tr&name=${encodeURIComponent(sehir)}`)).results?.[0]
    if (!yer) return null
    return jsonAl(`https://api.open-meteo.com/v1/forecast?latitude=${yer.latitude}&longitude=${yer.longitude}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=${gun}`)
  })()
  havaBellek.set(anahtar, { zaman: Date.now(), soz })
  soz.catch(() => havaBellek.delete(anahtar))
  return soz
}

function havaDurumu(k) {
  const kap = el('div', { className: 'orta' }, el('p', { className: 'alt' }, 'Hava durumu alınıyor…'))
  const derece = v => `${Math.round(v)}°`
  havaGetir(k.city, k.days).then(v => {
    if (!v) return kap.replaceChildren(el('p', { className: 'alt' }, `"${k.city}" adında bir yer bulamadım.`))
    const [, durum, simge] = hava(v.current.weather_code)
    const g = v.daily
    kap.replaceChildren(
      el('div', { className: 'hava-simdi' }, svg(CIZIM[simge]), el('p', { className: 'buyuk' }, derece(v.current.temperature_2m)),
        el('p', { className: 'alt' }, `${k.city}, ${durum.toLocaleLowerCase('tr')}`, el('br'), `${derece(g.temperature_2m_max[0])} / ${derece(g.temperature_2m_min[0])}`)),
      ...(k.days > 1 ? [el('ul', { className: 'gunler' }, ...g.time.map((t, i) => {
        const [, d, s] = hava(g.weather_code[i])
        return el('li', { title: d }, el('span', {}, new Date(`${t}T12:00`).toLocaleDateString('tr-TR', { weekday: 'short' })), svg(CIZIM[s]),
          el('b', {}, derece(g.temperature_2m_max[i])), el('span', {}, derece(g.temperature_2m_min[i])), el('span', { className: 'gizli' }, d))
      }))] : []))
  }).catch(() => kap.replaceChildren(el('p', { className: 'alt' }, 'Hava durumu servisine ulaşılamadı. Sayfayı yenileyince tekrar denerim.')))
  return kap
}

function cubukGrafik(k) {
  const degerler = k.data.map(d => d.value)
  const enAz = Math.min(0, ...degerler)
  const aralik = Math.max(0, ...degerler) - enAz || 1
  return el('ul', { className: 'cubuk-grafik' }, ...k.data.map(d => {
    const dolu = el('span')
    dolu.style.marginLeft = `${(Math.min(0, d.value) - enAz) / aralik * 100}%`
    dolu.style.width = `${Math.abs(d.value) / aralik * 100}%`
    return el('li', { title: `${d.label}: ${sayi(d.value, k.unit)}` }, el('span', {}, d.label), el('div', {}, dolu), el('b', {}, sayi(d.value, k.unit)))
  }))
}

function cizgiGrafik(k) {
  const degerler = k.data.map(d => d.value)
  const enAz = Math.min(...degerler)
  const aralik = Math.max(...degerler) - enAz || 1
  const nokta = k.data.map((d, i) => ({ ...d, x: i / (k.data.length - 1) * 100, y: 100 - (d.value - enAz) / aralik * 100 }))
  const cizgi = svg(`M${nokta.map(n => `${n.x} ${n.y}`).join('L')}`)
  cizgi.setAttribute('viewBox', '0 0 100 100')
  cizgi.setAttribute('preserveAspectRatio', 'none')
  const zirve = degerler.indexOf(Math.max(...degerler))
  return el('div', { className: 'cizgi-grafik' }, el('div', { className: 'alan' }, cizgi, ...nokta.map((n, i) => {
    const d = el('span', { className: `nokta${i === zirve || i === nokta.length - 1 ? ' etiketli' : ''}`, tabIndex: 0, role: 'img', 'aria-label': `${n.label}: ${sayi(n.value, k.unit)}` }, el('b', {}, sayi(n.value, k.unit)))
    d.style.left = `${n.x}%`
    d.style.top = `${n.y}%`
    return d
  })), el('div', { className: 'eksen' }, ...nokta.map(n => el('span', {}, n.label))))
}

const CIZERLER = {
  note: k => el('p', { className: 'not' }, k.text),
  todo: (k, isaretle) => el('ul', { className: 'yapilacak' }, ...k.items.map((m, i) => el('li', {}, el('label', {},
    el('input', { type: 'checkbox', checked: m.done, onchange: e => isaretle(i, e.target.checked) }), el('span', {}, m.text))))),
  countdown: geriSayim,
  clock: saat,
  weather: havaDurumu,
  link: k => el('ul', { className: 'linkler' }, ...k.links.map(l => el('li', {}, el('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, l.name)))),
  chart: k => (k.kind === 'line' ? cizgiGrafik : cubukGrafik)(k),
}

export const icerikCiz = (k, isaretle) => CIZERLER[k.type](k, isaretle)
