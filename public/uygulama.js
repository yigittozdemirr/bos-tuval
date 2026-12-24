import { EN_COK_KUTU, kararDogrula, kutuDogrula } from './sema.js'
import { el, icerikCiz } from './kutular.js'

const $ = id => document.getElementById(id)
const OTURUM = 'tuval:oturum'
const DAR = 2
const GENIS = 12

let kullanici = null
let kutular = []       // ekranda görünen hal; önizleme varsa öneri uygulanmıştır
let onizleme = null    // { islem, id, yedek }; yedek = önerilmeden önceki kutular, kalıcı olan odur
let secili = null      // "iyileştir" denen kutunun kimliği
let soru = null        // yapay zekâ eksik bilgi sorduysa { istek, mesaj }
let bekleyen = null    // süren isteğin AbortController'ı
let izgara = null
let sutun = GENIS
let ciziliyor = false

const bul = id => kutular.find(k => k.id === id)

// ---------- Kalıcılık ----------
const anahtar = () => `tuval:kutular:${kullanici}`

function kaydet() {
  try {
    localStorage.setItem(anahtar(), JSON.stringify(onizleme?.yedek ?? kutular))
  } catch {
    bildir('Tarayıcı deposu dolu ya da kapalı, son değişiklik kaydedilemedi.')
  }
}

function yukle() {
  const ham = localStorage.getItem(anahtar())
  if (!ham) return []
  const saglam = []
  let bozuk = false
  try {
    for (const k of JSON.parse(ham)) {
      try {
        if (typeof k.id !== 'string') throw new Error('kimlik yok')
        saglam.push({ ...kutuDogrula(k), id: k.id, olusturma: Number(k.olusturma) || Date.now(), niyetler: Array.isArray(k.niyetler) ? k.niyetler.map(String) : [], yer: k.yer ?? {} })
      } catch { bozuk = true }
    }
  } catch { bozuk = true }
  if (bozuk) {
    localStorage.setItem(`${anahtar()}:bozuk`, ham)
    bildir('Kayıtlı kutuların bir kısmı okunamadı. Bozuk kaydın bir kopyasını sakladım.')
  }
  return saglam
}

// ---------- Tuval ----------
const darBoy = w => (w >= 4 ? 2 : 1)
const boyut = k => ({ w: sutun === DAR ? darBoy(k.w) : k.w, h: k.h })

function yerleriAl() {
  for (const n of izgara.engine.nodes) {
    const k = bul(n.id)
    if (!k) continue
    k.yer[sutun] = { x: n.x, y: n.y, w: n.w, h: n.h }
    if (sutun === GENIS) { k.w = n.w; k.h = n.h }
  }
}

function dugme(ad, d, tikla) {
  const b = el('button', { type: 'button', title: ad, onclick: tikla })
  b.setAttribute('aria-label', ad)
  b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>` // d sabit, kullanıcı verisi değil
  return b
}

function kutuCiz(k) {
  const baslik = el('div', { className: 'kutu-ust' }, el('h3', {}, k.title), el('div', { className: 'islemler' },
    dugme('Nasıl oluştu?', 'M4 12a8 8 0 1 0 3-6.200M4 4v4h4M12 8v4l3 2', () => gecmisGoster(k)),
    dugme('İyileştir', 'M4 20l1-4L16 5l3 3L8 19z', () => sec(k.id)),
    dugme('Sil', 'M6 6l12 12M18 6L6 18', () => sil(k.id))))
  const kutu = el('article', { className: `kutu ${k.type}` }, baslik, icerikCiz(k, (i, done) => isaretle(k.id, i, done)))
  kutu.dataset.renk = k.color
  if (onizleme?.id === k.id) kutu.dataset.onizleme = onizleme.islem
  if (secili === k.id) kutu.dataset.secili = ''
  return kutu
}

function ciz() {
  ciziliyor = true
  izgara.removeAll(true, false)
  // Yeri belli olanlar önce: yeri olmayan kutu kalan boşluğa düşsün. Öneri en sona kalır ki çakışırsa yeri o alsın.
  const sirali = [...kutular].sort((a, b) => !a.yer[sutun] - !b.yer[sutun] || (a.id === onizleme?.id) - (b.id === onizleme?.id))
  for (const k of sirali) {
    const e = izgara.addWidget({ id: k.id, ...(k.yer[sutun] ?? { ...boyut(k), autoPosition: true }) })
    e.querySelector('.grid-stack-item-content').append(kutuCiz(k))
  }
  yerleriAl()
  ciziliyor = false
  iskeleCiz()
}

function izgaraKur() {
  izgara?.destroy(false)
  $('tuval').replaceChildren()
  sutun = innerWidth < 700 ? DAR : GENIS
  izgara = GridStack.init({
    column: sutun, cellHeight: 92, margin: 6, mode: 'float', alwaysShowResizeHandle: 'mobile',
    draggable: { handle: '.grid-stack-item-content', cancel: 'input,textarea,button,a,label', pause: 120 },
  }, $('tuval'))
  izgara.on('change', () => {
    if (ciziliyor) return
    yerleriAl()
    kaydet()
  })
  ciz()
}

function konumla(k, konum) {
  const [dikey, yatay] = konum.split('-')
  const b = k.yer[sutun] ?? boyut(k)
  const digerleri = kutular.filter(d => d.id !== k.id && d.yer[sutun]).map(d => d.yer[sutun].y + d.yer[sutun].h)
  k.yer[sutun] = {
    w: b.w, h: b.h,
    x: { sol: 0, orta: Math.floor((sutun - b.w) / 2), sag: sutun - b.w }[yatay],
    y: dikey === 'ust' ? 0 : Math.max(0, ...digerleri),
  }
}

// ---------- Kararı uygula ----------
function uygula(karar, niyet) {
  if (karar.action === 'sor') { soru = { istek: niyet, mesaj: karar.message }; return iskeleCiz() }
  soru = null
  if (karar.action === 'reddet') { iskeleCiz(); return bildir(karar.message) }

  const ayniOneri = onizleme && karar.id === onizleme.id && onizleme.islem !== 'sil'
  if (ayniOneri && karar.action === 'sil') return hayir()
  if (onizleme && !ayniOneri) {
    hayir()
    bildir('Önceki öneriyi saklamadan yenisine geçtim.')
  }
  const eski = karar.id && bul(karar.id)
  if (karar.id && !eski) return bildir('Değiştirmek istediğin kutu artık tuvalde yok.')
  if (karar.action === 'ekle' && kutular.length >= EN_COK_KUTU) return bildir(`Tuvalde en çok ${EN_COK_KUTU} kutu olabilir. Önce birini sil.`)

  if (!ayniOneri) onizleme = { islem: karar.action, yedek: structuredClone(kutular) }
  if (karar.action === 'sil') {
    onizleme.id = karar.id
  } else {
    const yeni = {
      ...karar.widget,
      id: eski?.id ?? crypto.randomUUID().slice(0, 8),
      olusturma: eski?.olusturma ?? Date.now(),
      niyetler: [...(eski?.niyetler ?? []), niyet],
      yer: structuredClone(eski?.yer ?? {}),
    }
    if (eski && (yeni.w !== eski.w || yeni.h !== eski.h)) {
      for (const [s, y] of Object.entries(yeni.yer)) {
        y.w = Number(s) === DAR ? darBoy(yeni.w) : yeni.w
        y.h = yeni.h
        y.x = Math.min(y.x, s - y.w)
      }
    }
    onizleme.id = yeni.id
    kutular = eski ? kutular.map(k => (k.id === eski.id ? yeni : k)) : [...kutular, yeni]
    if (karar.position) konumla(yeni, karar.position)
  }
  secili = null
  ciz()
  document.querySelector('[data-onizleme]')?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}

function evet() {
  if (!onizleme) return
  const { islem, id } = onizleme
  if (islem === 'sil') kutular = kutular.filter(k => k.id !== id)
  onizleme = null
  ciz()
  kaydet()
  bildir(islem === 'sil' ? 'Kutu silindi.' : 'Tuvaline sabitlendi.')
  $('istek').focus()
}

function hayir() {
  if (!onizleme) return
  kutular = onizleme.yedek
  onizleme = null
  ciz()
  $('istek').focus()
}

/** Kullanıcının elle yaptığı değişiklik, bekleyen önizleme reddedilse de kaybolmamalı. */
function herIkisinde(degistir) {
  kutular = degistir(kutular)
  if (onizleme) onizleme.yedek = degistir(onizleme.yedek)
  kaydet()
}

function isaretle(id, i, done) {
  herIkisinde(l => l.map(k => (k.id === id && k.items?.[i] ? { ...k, items: k.items.map((m, j) => (j === i ? { ...m, done } : m)) } : k)))
}

function sil(id) {
  if (onizleme?.id === id && onizleme.islem === 'ekle') return hayir()
  if (onizleme?.id === id) hayir()
  const k = bul(id)
  if (secili === id) secili = null
  herIkisinde(l => l.filter(x => x.id !== id))
  ciz()
  const sahibi = kullanici
  bildir(`"${k.title}" silindi.`, 'Geri al', () => {
    if (kullanici !== sahibi || bul(id)) return
    herIkisinde(l => [...l, structuredClone(k)])
    ciz()
  })
}

function sec(id) {
  secili = secili === id ? null : id
  soru = null
  ciz()
  $('istek').focus()
}

function gecmisGoster(k) {
  $('gecmis').querySelector('ol').replaceChildren(...k.niyetler.map(n => el('li', {}, n)))
  $('gecmis').showPopover()
}

// ---------- İskele: istek çubuğu ve sorular ----------
function iskeleCiz() {
  $('uygulama').dataset.bos = kutular.length === 0
  $('bos-baslik').hidden = kutular.length > 0 || !!soru
  const k = secili && bul(secili)
  $('hedef').hidden = !k
  if (k) $('hedef').textContent = `${k.title} ×`
  $('istek').placeholder = soru ? 'Cevabını yaz' : k ? 'Bu kutuda ne değişsin?' : onizleme ? 'Ya da ne değişsin, söyle' : 'Örneğin: yılbaşına geri sayım koy'
  $('gonder').textContent = bekleyen ? 'Düşünüyor…' : soru ? 'Cevapla' : k ? 'Değiştir' : 'Oluştur'
  $('gonder').disabled = !!bekleyen

  const satir = []
  if (onizleme) {
    const silme = onizleme.islem === 'sil'
    const { title } = bul(onizleme.id)
    // Modelin mesajı "eklendi" diyebiliyor; kutu daha saklanmadığı için metni kod yazar.
    const aciklama = { ekle: `"${title}" kutusunu hazırladım.`, guncelle: `"${title}" kutusunun yeni hali bu.`, sil: `"${title}" kutusu tuvalden kalkacak.` }[onizleme.islem]
    satir.push(el('div', {}, el('strong', {}, silme ? 'Sileyim mi?' : 'Saklayayım mı?'), el('p', {}, aciklama)),
      el('div', { className: 'dugmeler' }, el('button', { type: 'button', id: 'evet', className: 'ana', onclick: evet }, silme ? 'Evet, sil' : 'Evet, sakla'),
        el('button', { type: 'button', id: 'hayir', onclick: hayir }, 'Hayır')))
  } else if (soru) {
    satir.push(el('strong', {}, soru.mesaj), el('button', { type: 'button', onclick: () => { soru = null; iskeleCiz() } }, 'Vazgeç'))
  }
  $('konusma').replaceChildren(...satir)
}

let bildirimSayaci
function bildir(mesaj, dugmeAdi, tikla) {
  clearTimeout(bildirimSayaci)
  const kapat = () => $('bildirim').replaceChildren()
  $('bildirim').replaceChildren(el('div', {}, el('span', {}, mesaj),
    ...(dugmeAdi ? [el('button', { type: 'button', onclick: () => { kapat(); tikla() } }, dugmeAdi)] : [])))
  bildirimSayaci = setTimeout(kapat, 7000)
}

function yerelSimdi() {
  const d = new Date()
  return `${new Date(d - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)} ${d.toLocaleDateString('tr-TR', { weekday: 'long' })}`
}

async function kararIste(istek, sinyal) {
  let r
  try {
    r = await fetch('/api/niyet', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ istek, secili: secili ?? onizleme?.id ?? null, simdi: yerelSimdi(), kutular: kutular.map(k => ({ id: k.id, ...kutuDogrula(k) })) }),
      signal: AbortSignal.any([sinyal, AbortSignal.timeout(22_000)]),
    })
  } catch (e) {
    if (sinyal.aborted) throw e
    throw new Error(e.name === 'TimeoutError' ? 'Cevap çok uzun sürdü. Tekrar dener misin?' : 'Sunucuya ulaşamadım. İnternet bağlantını kontrol edip tekrar dene.')
  }
  const cevap = await r.json().catch(() => null)
  if (!r.ok) throw new Error(cevap?.hata ?? 'Sunucu beklenmedik bir cevap verdi. Tekrar dener misin?')
  try { return kararDogrula(cevap, kutular.map(k => k.id)) } catch { throw new Error('Gelen kutu tanımı bozuktu, tuvaline dokunmadım. Tekrar dener misin?') }
}

async function gonder(metin) {
  metin = metin.trim()
  if (!metin || bekleyen) return
  if (onizleme && !secili) {
    const temiz = metin.toLocaleLowerCase('tr').replace(/[.!,]/g, '')
    if (/^(evet|olur|tamam|sakla|evet sakla|evet sil)$/.test(temiz)) { $('istek').value = ''; return evet() }
    if (/^(hayır|yok|istemem|vazgeç|saklama)$/.test(temiz)) { $('istek').value = ''; return hayir() }
  }
  const niyet = soru ? `${soru.istek} (${soru.mesaj} ${metin})` : metin
  const kontrol = bekleyen = new AbortController()
  iskeleCiz()
  try {
    const karar = await kararIste(niyet, kontrol.signal)
    if (kontrol.signal.aborted) return
    $('istek').value = ''
    uygula(karar, niyet)
  } catch (e) {
    if (!kontrol.signal.aborted) bildir(e.message) // yazdığı metin kutuda kalır, tekrar deneyebilir
  } finally {
    if (bekleyen === kontrol) { bekleyen = null; iskeleCiz() }
  }
}

function sesKur() {
  const Tanima = window.SpeechRecognition ?? window.webkitSpeechRecognition
  if (!Tanima) return
  const t = new Tanima()
  t.lang = 'tr-TR'
  t.onresult = e => { $('istek').value = e.results[0][0].transcript; gonder($('istek').value) }
  t.onerror = e => bildir(e.error === 'not-allowed' ? 'Mikrofon izni verilmedi. Yazarak devam edebilirsin.' : 'Seni duyamadım. Tekrar dener misin?')
  t.onend = () => $('ses').setAttribute('aria-pressed', 'false')
  $('ses').hidden = false
  $('ses').onclick = () => {
    if ($('ses').getAttribute('aria-pressed') === 'true') return t.stop()
    $('ses').setAttribute('aria-pressed', 'true')
    t.start()
  }
}

// ---------- Oturum ----------
// shortcut: şifresiz yerel oturum, tuvaller cihazlar arası taşınacaksa Firebase/Supabase Auth'a geçilmeli.
function oturumAc(ad) {
  kullanici = ad
  localStorage.setItem(OTURUM, ad)
  $('giris').hidden = true
  $('uygulama').hidden = false
  $('kim').textContent = ad
  kutular = yukle()
  izgaraKur()
  $('istek').focus()
}

function oturumKapat() {
  bekleyen?.abort()
  bekleyen = onizleme = secili = soru = kullanici = null
  kutular = []
  localStorage.removeItem(OTURUM)
  $('bildirim').replaceChildren()
  $('istek').value = ''
  $('uygulama').hidden = true
  $('giris').hidden = false
  $('ad').value = ''
  $('ad').focus()
}

$('giris-formu').onsubmit = e => {
  e.preventDefault()
  const ad = $('ad').value.trim().toLocaleLowerCase('tr')
  if (ad) oturumAc(ad)
}
$('cikis').onclick = oturumKapat
$('istek-formu').onsubmit = e => { e.preventDefault(); gonder($('istek').value) }
$('hedef').onclick = () => sec(secili)
// pause: sürüklenen kutu, üstünden geçtiği kutuları hemen itmesin. Duraklamadan bırakılınca gridstack 14.1.1 son yeri
// atlıyor; bırakma anında yerleşimi kendimiz tetikliyoruz (window, gridstack'in document dinleyicisinden önce çalışır).
addEventListener('mouseup', e => document.querySelector('.ui-draggable-dragging')?.ddElement?.ddDraggable?._callDrag(e), true)
// Dokunmatik ekranda üzerine gelme yok: kutuya dokununca düğmeleri açılır.
$('tuval').addEventListener('click', e => {
  const k = e.target.closest('.kutu')
  document.querySelectorAll('.kutu.acik').forEach(d => d !== k && d.classList.remove('acik'))
  k?.classList.add('acik')
})
addEventListener('resize', () => { if (kullanici && (innerWidth < 700 ? DAR : GENIS) !== sutun) izgaraKur() })
setInterval(() => document.querySelectorAll('[data-tik]').forEach(e => e.tik()), 1000)
sesKur()

const acik = localStorage.getItem(OTURUM)
if (acik) oturumAc(acik)
else $('giris').hidden = false
