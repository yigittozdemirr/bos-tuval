import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { SemaHatasi, kararDogrula, kutuDogrula } from '../public/sema.js'
import { NiyetHatasi, kararVer } from '../lib/niyet.js'
import { POST } from '../api/niyet.js'

const golden = JSON.parse(readFileSync(new URL('./golden.json', import.meta.url)))
const kutu = golden.ornekler[0].beklenen.widget

test('golden set şemaya uyar ve doğrulayıcı hiçbir alanı değiştirmez', () => {
  assert.equal(golden.ornekler.length, 10)
  const idler = golden.tuval.map(k => k.id)
  for (const { beklenen } of [...golden.ornekler, ...golden.islemler]) assert.deepEqual(kararDogrula(beklenen, idler), beklenen)
})

test('bozuk kutular reddedilir', () => {
  const bozuk = [
    null, {}, { ...kutu, type: 'script' }, { ...kutu, type: 'constructor' }, { ...kutu, title: ' ' }, { ...kutu, w: 'geniş' },
    { ...kutu, target: 'yarın' }, { ...kutu, target: '2027-02-31T09:00' },
    { ...kutu, type: 'clock', timezone: 'Mars/Olympus' }, { ...kutu, type: 'todo', items: [] },
    { ...kutu, type: 'link', links: [{ name: 'x', url: 'javascript:alert(1)' }] },
    { ...kutu, type: 'chart', data: [{ label: 'a', value: 1 }, { label: 'b', value: 'çok' }] },
  ]
  for (const k of bozuk) assert.throws(() => kutuDogrula(k), SemaHatasi, JSON.stringify(k))
})

test('boyut sınıra çekilir, yabancı alan ve renk düşer', () => {
  const k = kutuDogrula({ ...kutu, w: 99, h: 0, color: 'url(x)', html: '<img onerror=1>' })
  assert.deepEqual([k.w, k.h, k.color, 'html' in k], [12, 1, 'beyaz', false])
})

test('tuvalde olmayan kutu değiştirilemez ya da silinemez', () => {
  assert.throws(() => kararDogrula({ action: 'sil', id: 'yok', message: '' }, ['a']), SemaHatasi)
})

const girdi = { istek: 'yılbaşı', kutular: [], simdi: golden.simdi }
const gemini = (govde, status = 200) => async () => Response.json(govde, { status })
const metin = t => ({ candidates: [{ content: { parts: [{ text: t }] } }] })
const durum = d => e => e instanceof NiyetHatasi && e.durum === d && e.message.length > 10

test('sunucu: geçerli cevap karara döner', async () => {
  const { karar } = await kararVer(girdi, { anahtar: 'x', fetchImpl: gemini(metin(JSON.stringify(golden.ornekler[0].beklenen))) })
  assert.equal(karar.widget.type, 'countdown')
})

test('sunucu: kota, API hatası, bozuk çıktı, zaman aşımı ve ağ hatası anlaşılır mesaja döner', async () => {
  const asili = (_, { signal }) => new Promise((_, red) => signal.addEventListener('abort', () => red(signal.reason)))
  const durumlar = [
    [gemini({}, 429), 429], [gemini({}, 500), 502], [gemini(metin('{"action":')), 422], [gemini(metin('{"action":"ekle"}')), 422],
    [gemini({}), 422], [async () => { throw new TypeError('ağ') }, 502],
  ]
  for (const [fetchImpl, kod] of durumlar) await assert.rejects(kararVer(girdi, { anahtar: 'x', fetchImpl }), durum(kod))
  // AbortSignal.timeout süreci ayakta tutmaz, bu yüzden testte ayrı bir zamanlayıcı açık kalır.
  const ayakta = setTimeout(() => {}, 2000)
  await assert.rejects(kararVer(girdi, { anahtar: 'x', fetchImpl: asili, zamanAsimi: 20 }), durum(504))
  clearTimeout(ayakta)
})

test('sunucu: geçici 5xx bir kez yeniden denenir', async () => {
  let cagri = 0
  const fetchImpl = async () => (++cagri === 1 ? Response.json({}, { status: 503 }) : Response.json(metin(JSON.stringify(golden.ornekler[0].beklenen))))
  assert.equal((await kararVer(girdi, { anahtar: 'x', fetchImpl })).karar.action, 'ekle')
  assert.equal(cagri, 2)
})

test('sunucu: anahtar yoksa ve girdi bozuksa LLM hiç çağrılmaz', async () => {
  const cagrilmamali = () => assert.fail('LLM çağrıldı')
  await assert.rejects(kararVer(girdi, { anahtar: '', fetchImpl: cagrilmamali }), durum(503))
  await assert.rejects(kararVer({ ...girdi, istek: ' ' }, { anahtar: 'x', fetchImpl: cagrilmamali }), durum(400))
  await assert.rejects(kararVer({ ...girdi, istek: 'a'.repeat(601) }, { anahtar: 'x', fetchImpl: cagrilmamali }), durum(400))
})

test('uç nokta: bozuk JSON 400, dakikada 12 istekten sonrası 429', async t => {
  t.mock.method(Date, 'now', () => 0) // dakika değişimi sayacı sıfırlayıp testi rastgele düşürmesin
  const iste = () => POST(new Request('http://x/api/niyet', { method: 'POST', body: '{', headers: { 'x-forwarded-for': '1.2.3.4' } }))
  const kodlar = []
  for (let i = 0; i < 13; i++) kodlar.push((await iste()).status)
  assert.equal(kodlar[0], 400)
  assert.equal(kodlar.at(-1), 429)
})
