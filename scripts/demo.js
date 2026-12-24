// Demo videosu: canlı sitede, gerçek yapay zekâ ile baştan sona kullanım. Çıktı docs/demo.mp4 ve ekran görüntüleri.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const adres = process.env.ADRES ?? 'https://bos-tuval.vercel.app'
const boy = { width: 1280, height: 720 }
const klasor = mkdtempSync(join(tmpdir(), 'demo-'))
const tarayici = await chromium.launch({ channel: 'msedge' })
const baglam = await tarayici.newContext({ viewport: boy, recordVideo: { dir: klasor, size: boy }, locale: 'tr-TR', timezoneId: 'Europe/Istanbul', colorScheme: 'light' })
const page = await baglam.newPage()
const kayitBasi = Date.now()
page.setDefaultTimeout(30_000)
const dur = ms => page.waitForTimeout(ms)

let yazi = ''
const giydir = () => page.evaluate(y => {
  document.getElementById('demo-yazi')?.remove()
  const d = Object.assign(document.createElement('div'), { id: 'demo-yazi', textContent: y })
  d.style.cssText = 'position:fixed;z-index:999;top:12px;left:16px;padding:6px 14px;border-radius:9px;background:#141923;color:#fff;font:600 17px Bricolage,sans-serif'
  document.body.append(d)
  if (document.getElementById('demo-imlec')) return
  const i = Object.assign(document.createElement('div'), { id: 'demo-imlec' })
  i.style.cssText = 'position:fixed;z-index:1000;left:-40px;top:-40px;width:22px;height:22px;margin:-11px;border-radius:50%;background:rgb(20 25 35/.35);border:2px solid #fff;box-shadow:0 0 0 1.5px #141923;pointer-events:none'
  document.body.append(i)
  addEventListener('mousemove', e => { i.style.left = `${e.clientX}px`; i.style.top = `${e.clientY}px` }, true)
}, yazi)
const foto = async path => {
  await page.evaluate(() => document.querySelectorAll('[id^=demo-]').forEach(e => { e.hidden = true }))
  await page.screenshot({ path })
  await page.evaluate(() => document.querySelectorAll('[id^=demo-]').forEach(e => { e.hidden = false }))
}
const anlat = async y => { yazi = y; await giydir(); await dur(900) }
const git = async (l, konum) => { const b = await l.boundingBox(); await page.mouse.move(b.x + (konum?.x ?? b.width / 2), b.y + (konum?.y ?? b.height / 2), { steps: 22 }) }
const tikla = async l => { await git(l); await dur(250); await l.click() }
const soyle = async m => { await page.locator('#istek').pressSequentially(m, { delay: 38 }); await dur(350); await page.locator('#istek').press('Enter') }
const sakla = async () => { await page.locator('#evet').waitFor(); await dur(1700); await tikla(page.locator('#evet')); await dur(1100) }
const kutu = ad => page.locator('.kutu', { has: page.locator('h3', { hasText: ad }) }).first()
const cek = async (dx, dy) => {
  const { x, y } = await page.evaluate(() => { const i = document.getElementById('demo-imlec').style; return { x: parseFloat(i.left), y: parseFloat(i.top) } })
  await page.mouse.down(); await page.mouse.move(x + dx, y + dy, { steps: 40 }); await dur(250); await page.mouse.up(); await dur(1100)
}

await page.goto(adres)
const bosSure = (Date.now() - kayitBasi) / 1000 // sayfa yüklenene kadarki beyaz ekran videodan kesilir
await anlat('Giriş yapıyorum')
await page.getByLabel('Kullanıcı adın').pressSequentially('yigit', { delay: 90 })
await tikla(page.getByRole('button', { name: 'Tuvalimi aç' }))
await anlat('Tuval bomboş')
await dur(1200)
await foto('docs/bos-tuval.png')

await anlat('1. kutu: eksik bilgiyi uydurmuyor, soruyor')
await soyle('Final sınavıma geri sayım koy')
await page.getByRole('button', { name: 'Vazgeç' }).waitFor()
await dur(1500)
await soyle('15 Ocak saat 09:00')
await page.locator('#evet').waitFor()
await dur(600)
await foto('docs/onizleme.png')
await sakla()

await anlat('2. kutu: haftalık hava durumu')
await soyle('İstanbul için haftalık hava durumu')
await sakla()
await anlat('3. kutu: yapılacaklar')
await soyle('Bugünkü yapılacaklarım: ödevi teslim et, markete git, spor yap')
await sakla()
await tikla(page.getByLabel(/ödevi teslim et/i))
await dur(700)

await anlat('Hayır deyince iz kalmıyor')
await soyle("Tokyo'da saat kaç")
await page.locator('#hayir').waitFor()
await dur(1600)
await tikla(page.locator('#hayir'))
await dur(1300)

await anlat('Taşıma ve boyutlandırma')
const yapilacak = page.locator('.kutu.todo')
await git(yapilacak, { x: 90, y: 22 })
await cek(-420, 288)
const b = await yapilacak.boundingBox()
await git(yapilacak, { x: b.width - 14, y: b.height - 14 })
await cek(215, -92)
const son = await yapilacak.evaluate(e => { const n = e.closest('.grid-stack-item').gridstackNode; return [n.x, n.y, n.w, n.h].join() })
if (son !== '5,3,5,2') throw new Error(`Taşıma/boyutlandırma beklenen gibi olmadı: ${son}`)

await anlat('Var olan kutuyu iyileştirme')
await soyle('Geri sayıma ilerleme çubuğu ekle')
await sakla()
await git(page.locator('.kutu.countdown'))
await tikla(page.locator('.kutu.countdown').getByRole('button', { name: 'Nasıl oluştu?' }))
await anlat('Her kutu hangi cümlelerden doğduğunu hatırlıyor')
await dur(1800)
await page.keyboard.press('Escape')

await anlat('4. kutu: verdiğim sayılardan grafik')
await soyle('Sınav notlarımın grafiği: matematik 70, fizik 85, kimya 60')
await sakla()
await page.mouse.move(640, 5)
await dur(7200) // bildirim kapansın
await foto('docs/dolu-tuval.png')

await anlat('Silme de onay istiyor')
await soyle('Hava durumunu sil')
await sakla()

await anlat('Sayfayı yeniliyorum')
await dur(500)
await page.reload()
await page.locator('.kutu').first().waitFor()
await anlat('Kutular yerinde ve boyutunda duruyor')
await dur(3000)

const video = page.video()
await baglam.close()
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', await video.path(), '-ss', String(bosSure), '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'docs/demo.mp4'])
await tarayici.close()
rmSync(klasor, { recursive: true })
