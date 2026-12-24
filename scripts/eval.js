// Golden set'i gerçek Gemini ile ölçer (14 istek; ücretsiz katman dakikada 15'e izin verir).
// "--tekrar": aynı istekleri yeniden gönderir ve cevapları kayıtlı eval-sonuc.json ile karşılaştırır (determinizm).
import { readFile, writeFile } from 'node:fs/promises'
import { setTimeout as bekle } from 'node:timers/promises'
import { MODEL, kararVer } from '../lib/niyet.js'

const yol = ad => new URL(`../test/${ad}`, import.meta.url)
const golden = JSON.parse(await readFile(yol('golden.json'), 'utf8'))
const ornekler = [...golden.ornekler.map(o => ({ ...o, kutular: [] })), ...golden.islemler.map(o => ({ ...o, kutular: golden.tuval }))]
const oku = (o, alan) => alan.split('.').reduce((v, a) => v?.[a], o)

async function olc(o) {
  const t0 = performance.now()
  try {
    const { karar, token } = await kararVer({ istek: o.istek, kutular: o.kutular, simdi: golden.simdi }, { anahtar: process.env.GEMINI_API_KEY })
    return { karar, token, ms: Math.round(performance.now() - t0) }
  } catch (e) { return { hata: e.message, token: { giris: 0, cikis: 0 }, ms: Math.round(performance.now() - t0) } }
}

const tekrar = process.argv.includes('--tekrar')
const onceki = tekrar && JSON.parse(await readFile(yol('eval-sonuc.json'), 'utf8')).sonuc
const ARALIK_MS = 4300 // dakikada 14 istek
const cevaplar = await Promise.all(ornekler.map(async (o, i) => { await bekle(i * ARALIK_MS); return olc(o) }))

const sonuc = ornekler.map((o, i) => {
  const { karar, hata, ms, token } = cevaplar[i]
  const b = o.beklenen
  return {
    istek: o.istek, sema: !!karar, ms, token,
    islem: karar?.action === b.action && karar?.id === b.id && karar?.position === b.position,
    tur: karar?.widget?.type === b.widget?.type,
    alanlar: (o.kontrol ?? []).every(a => oku(karar?.widget, a) === oku(b.widget, a)),
    ...(tekrar && { ayni: JSON.stringify(onceki[i].cevap) === JSON.stringify(karar) }),
    cevap: karar ?? hata,
  }
})
const say = ad => `${sonuc.filter(s => s[ad]).length}/${sonuc.length}`
const ort = f => Math.round(sonuc.reduce((t, s) => t + f(s), 0) / sonuc.length)
const ozet = { model: MODEL, sema: say('sema'), islem: say('islem'), tur: say('tur'), alanlar: say('alanlar'), ...(tekrar && { ayni: say('ayni') }), ortalamaMs: ort(s => s.ms), ortalamaGiris: ort(s => s.token.giris), ortalamaCikis: ort(s => s.token.cikis) }
await writeFile(yol('eval-sonuc.json'), JSON.stringify({ ozet, sonuc }, null, 2) + '\n')
console.log(ozet)
for (const s of sonuc.filter(s => !(s.sema && s.islem && s.tur && s.alanlar) || s.ayni === false)) console.log('FARK', JSON.stringify(s))
