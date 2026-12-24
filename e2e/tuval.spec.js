import { expect, test } from '@playwright/test'

const kutu = (o = {}) => ({ type: 'countdown', title: 'Final', target: '2027-01-15T09:00', progress: false, w: 4, h: 2, color: 'mavi', ...o })
const ekle = o => ({ action: 'ekle', message: 'Kutunu hazırladım.', widget: kutu(o) })
const NOT = { type: 'note', title: 'Notum', text: 'Süt al', w: 3, color: 'sari' }

/** LLM yerine sıradaki hazır kararı döndürür; fonksiyon verilirse gelen isteğe göre üretir. */
async function llm(page, ...kararlar) {
  await page.route('**/api/niyet', r => {
    const k = kararlar.shift()
    const c = typeof k === 'function' ? k(r.request().postDataJSON()) : k
    return c.ham !== undefined ? r.fulfill({ status: c.durum ?? 200, body: c.ham }) : r.fulfill({ status: c.durum ?? 200, json: c })
  })
}
const gir = async (page, ad = 'Yiğit') => { await page.goto('/'); await page.getByLabel('Kullanıcı adın').fill(ad); await page.getByRole('button', { name: 'Tuvalimi aç' }).click() }
const soyle = async (page, m) => { await page.locator('#istek').fill(m); await page.locator('#istek').press('Enter') }
const evet = page => page.locator('#evet').click()
const kutular = page => page.locator('.kutu')
const yer = l => l.evaluate(e => { const n = e.closest('.grid-stack-item').gridstackNode; return [n.x, n.y, n.w, n.h] })

test('Z1 Z2: giriş boş tuval açar, kullanıcılar birbirinin tuvalini görmez', async ({ page }) => {
  await llm(page, ekle())
  await gir(page, 'Ayşe')
  await expect(page.getByText('Burası boş. Ne görmek istersin?')).toBeVisible()
  await expect(kutular(page)).toHaveCount(0)
  await soyle(page, 'finale geri sayım'); await evet(page)
  await page.getByRole('button', { name: 'Çıkış' }).click()
  await gir(page, 'Mehmet')
  await expect(kutular(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Çıkış' }).click()
  await gir(page, 'AYŞE')
  await expect(kutular(page)).toHaveCount(1)
})

test('Z3 Z4: önizleme gelir; Hayır iz bırakmaz, Evet kaydeder', async ({ page }) => {
  await llm(page, ekle(), ekle(), ekle(NOT))
  await gir(page)
  await soyle(page, 'finale geri sayım')
  await expect(page.getByText('Saklayayım mı?')).toBeVisible()
  await expect(page.locator('[data-onizleme=ekle]')).toHaveCount(1)
  await page.reload()
  await expect(kutular(page)).toHaveCount(0) // onaylanmayan öneri kalıcı değil
  await soyle(page, 'finale geri sayım')
  await page.locator('#hayir').click()
  await expect(kutular(page)).toHaveCount(0)
  await soyle(page, 'not al: süt')
  await expect(page.locator('[data-onizleme]')).toBeVisible()
  await soyle(page, 'evet') // onay yazarak da verilebilir
  await expect(page.locator('[data-onizleme]')).toHaveCount(0)
  await page.reload()
  await expect(page.getByText('Süt al')).toBeVisible()
})

test('Z5 Z7: sürüklenen ve boyutlanan kutu yenilemeden sonra yerinde kalır', async ({ page }) => {
  await llm(page, ekle())
  await gir(page)
  await soyle(page, 'finale geri sayım'); await evet(page)
  const k = kutular(page)
  expect(await yer(k)).toEqual([0, 0, 4, 2])
  const cek = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 8 }); await page.mouse.move(x + dx, y + dy, { steps: 8 }); await page.mouse.up() }
  let b = await k.boundingBox()
  await cek(b.x + 60, b.y + 60, 430, 190)
  await expect.poll(() => yer(k)).toEqual([4, 2, 4, 2])
  await page.waitForTimeout(400)
  b = await k.boundingBox()
  await k.hover()
  await cek(b.x + b.width - 14, b.y + b.height - 14, 215, 95)
  await expect.poll(() => yer(k)).toEqual([4, 2, 6, 3])
  await page.reload()
  expect(await yer(k)).toEqual([4, 2, 6, 3])
})

test('Z5: kutu, diğer kutuların altındaki boşluğa bırakılabilir ve onları itmez', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 })
  await page.addInitScript(() => {
    const n = (id, x, w, h) => ({ id, type: 'note', title: id, text: 'x', w, h, niyetler: [], yer: { 12: { x, y: 0, w, h } } })
    localStorage['tuval:oturum'] = 'ali'
    localStorage['tuval:kutular:ali'] = JSON.stringify([n('sol', 0, 4, 2), n('orta', 4, 5, 3), n('sag', 9, 3, 3)])
  })
  await page.goto('/')
  const sag = kutular(page).filter({ hasText: 'sag' })
  const b = await sag.boundingBox()
  await page.mouse.move(b.x + 90, b.y + 22); await page.mouse.down(); await page.mouse.move(b.x - 330, b.y + 310, { steps: 40 }); await page.mouse.up()
  await expect.poll(() => yer(sag)).toEqual([5, 3, 3, 3])
  expect(await yer(kutular(page).filter({ hasText: 'orta' }))).toEqual([4, 0, 5, 3])
})

test('Z6: kutu iyileştirilir, reddedilirse eski hali döner; silinir ve geri alınır', async ({ page }) => {
  const iyilestir = g => ({ action: 'guncelle', id: g.secili, message: 'Çubuk ekledim.', widget: kutu({ progress: true }) })
  await llm(page, ekle(), iyilestir, iyilestir, g => ({ action: 'sil', id: g.kutular[0].id, message: '' }))
  await gir(page)
  await soyle(page, 'finale geri sayım'); await evet(page)
  await kutular(page).hover()
  await page.getByRole('button', { name: 'İyileştir' }).click()
  await soyle(page, 'ilerleme çubuğu ekle')
  await expect(page.getByRole('progressbar')).toBeVisible()
  await page.locator('#hayir').click()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await kutular(page).hover()
  await page.getByRole('button', { name: 'İyileştir' }).click()
  await soyle(page, 'ilerleme çubuğu ekle'); await evet(page)
  await page.reload()
  await expect(page.getByRole('progressbar')).toBeVisible()
  await kutular(page).hover()
  await page.getByRole('button', { name: 'Nasıl oluştu?' }).click()
  await expect(page.locator('#gecmis li')).toHaveText(['finale geri sayım', 'ilerleme çubuğu ekle'])
  await page.keyboard.press('Escape')
  await soyle(page, 'geri sayımı sil')
  await expect(page.getByText('Sileyim mi?')).toBeVisible()
  await page.locator('#hayir').click()
  await kutular(page).hover()
  await page.getByRole('button', { name: 'Sil', exact: true }).click()
  await expect(kutular(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Geri al' }).click()
  await expect(kutular(page)).toHaveCount(1)
})

test('önizleme beklerken işaretlenen madde, öneri reddedilse de kaybolmaz', async ({ page }) => {
  await llm(page, ekle({ type: 'todo', title: 'Bugün', items: [{ text: 'Spor', done: false }], w: 3, h: 3 }), ekle())
  await gir(page)
  await soyle(page, 'yapılacak: spor'); await evet(page)
  await soyle(page, 'finale geri sayım')
  await page.getByLabel('Spor').check()
  await page.locator('#hayir').click()
  await expect(page.getByLabel('Spor')).toBeChecked()
  await page.reload()
  await expect(page.getByLabel('Spor')).toBeChecked()
})

test('eksik bilgi sorulur, cevap ilk istekle birleşir; "sağa taşı" yeri değiştirir', async ({ page }) => {
  let ikinci
  await llm(page, { action: 'sor', message: 'Final ne zaman?' }, g => { ikinci = g.istek; return ekle() },
    g => ({ action: 'guncelle', id: g.kutular[0].id, position: 'ust-sag', message: '', widget: kutu() }))
  await gir(page)
  await soyle(page, 'finale geri sayım koy')
  await expect(page.getByText('Final ne zaman?')).toBeVisible()
  await soyle(page, '15 Ocak 09:00')
  await evet(page)
  expect(ikinci).toBe('finale geri sayım koy (Final ne zaman? 15 Ocak 09:00)')
  await soyle(page, 'sağ üste taşı'); await evet(page)
  expect(await yer(kutular(page))).toEqual([8, 0, 4, 2])
})

test('Z9: API hatası, bozuk çıktı ve bağlantı kopması tuvali bozmaz', async ({ page }) => {
  const hatalar = []
  page.on('pageerror', e => hatalar.push(e.message))
  await llm(page, ekle(), { durum: 429, hata: 'Bir dakika sonra tekrar dene.' }, { ham: '<html>500</html>', durum: 500 }, { ham: 'bozuk' }, ekle({ type: 'virus' }), ekle({ type: 'link', links: [{ name: 'x', url: 'javascript:alert(1)' }] }))
  await gir(page)
  await soyle(page, 'finale geri sayım'); await evet(page)
  for (const mesaj of ['Bir dakika sonra', 'beklenmedik bir cevap', 'bozuktu', 'bozuktu', 'bozuktu']) {
    await soyle(page, 'bir şey ekle')
    await expect(page.locator('#bildirim')).toContainText(mesaj)
    await expect(page.locator('#istek')).toHaveValue('bir şey ekle')
    await page.locator('#bildirim').evaluate(e => e.replaceChildren())
  }
  await page.unroute('**/api/niyet')
  await page.route('**/api/niyet', r => r.abort())
  await soyle(page, 'bir şey ekle')
  await expect(page.locator('#bildirim')).toContainText('Sunucuya ulaşamadım')
  await expect(kutular(page)).toHaveCount(1)
  expect(hatalar).toEqual([])
})

test('Z9: bozuk yerel kayıt sayfayı çökertmez, sağlam kutular kalır', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage['tuval:oturum'] = 'ali'
    localStorage['tuval:kutular:ali'] = JSON.stringify([{ id: 'a', type: 'note', title: 'Sağlam', text: 'dur', w: 3, h: 2, niyetler: [], yer: {} }, { id: 'b', type: 'yok' }])
  })
  await page.goto('/')
  await expect(kutular(page)).toHaveCount(1)
  expect(await page.evaluate(() => localStorage['tuval:kutular:ali:bozuk'])).toContain('yok')
})

test('kutu metnindeki HTML çalışmaz, düz yazı görünür', async ({ page }) => {
  await llm(page, ekle({ ...NOT, title: '<b>x</b>', text: '<img src=x onerror="window.xss=1">' }))
  await gir(page)
  await soyle(page, 'not'); await evet(page)
  await expect(page.getByText('<img src=x')).toBeVisible()
  expect(await page.evaluate(() => window.xss)).toBeUndefined()
})

test('telefon: dokununca düğmeler açılır, kutu silinir; geniş ekran yeri korunur', async ({ browser }) => {
  const baglam = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true })
  const page = await baglam.newPage()
  await page.addInitScript(() => {
    localStorage['tuval:oturum'] = 'ali'
    localStorage['tuval:kutular:ali'] ??= JSON.stringify(['a', 'b'].map((id, i) => ({ id, type: 'note', title: `Not ${id}`, text: 'x', w: 4, h: 2, niyetler: [], yer: { 12: { x: 6, y: i * 2, w: 4, h: 2 } } })))
  })
  await page.goto('/')
  await expect(kutular(page)).toHaveCount(2)
  const ilk = kutular(page).filter({ hasText: 'Not a' })
  const silDugmesi = ilk.getByRole('button', { name: 'Sil', exact: true })
  await expect(ilk.locator('.islemler')).toHaveCSS('opacity', '0')
  await ilk.tap({ position: { x: 40, y: 80 } })
  await expect(ilk.locator('.islemler')).toHaveCSS('opacity', '1')
  await silDugmesi.tap()
  await expect(kutular(page)).toHaveCount(1)
  const kayit = await page.evaluate(() => JSON.parse(localStorage['tuval:kutular:ali']))
  expect(kayit.map(k => k.yer[12])).toEqual([{ x: 6, y: 2, w: 4, h: 2 }])
  await baglam.close()
})

const SABIT = [
  { ...kutu({ progress: true, w: 5 }), yer: { 12: { x: 0, y: 0, w: 5, h: 2 } } },
  { ...kutu({ type: 'weather', title: 'İstanbul', city: 'İstanbul', days: 7, color: 'yesil' }), yer: { 12: { x: 5, y: 0, w: 4, h: 3 } } },
  { ...kutu({ type: 'clock', title: 'Tokyo', timezone: 'Asia/Tokyo', color: 'mor' }), yer: { 12: { x: 9, y: 0, w: 3, h: 2 } } },
  { ...kutu({ type: 'todo', title: 'Bugün', items: [{ text: 'Ödevi teslim et', done: true }, { text: 'Markete git', done: false }], color: 'sari' }), yer: { 12: { x: 0, y: 2, w: 3, h: 3 } } },
  { ...kutu({ type: 'note', title: 'Hediye', text: 'Anneme doğum günü hediyesi bak.', color: 'beyaz' }), yer: { 12: { x: 9, y: 2, w: 3, h: 2 } } },
  { ...kutu({ type: 'chart', title: 'Sınav notları', kind: 'bar', unit: '', data: [{ label: 'Matematik', value: 70 }, { label: 'Fizik', value: 85 }, { label: 'Kimya', value: 60 }], color: 'mercan' }), yer: { 12: { x: 3, y: 3, w: 4, h: 2 } } },
  { ...kutu({ type: 'chart', title: 'Haftalık adım', kind: 'line', unit: 'bin', data: [4, 7, 5, 9, 6].map((value, i) => ({ label: ['Pzt', 'Sal', 'Çar', 'Per', 'Cum'][i], value })), color: 'mavi' }), yer: { 12: { x: 7, y: 4, w: 5, h: 2 } } },
].map((k, i) => ({ ...k, id: `k${i}`, olusturma: Date.parse('2026-12-10T09:00:00+03:00'), niyetler: [] }))

for (const [ad, boyut, tema] of [['dolu-tuval', { width: 1280, height: 800 }, 'light'], ['dolu-tuval-koyu', { width: 1280, height: 800 }, 'dark'], ['dolu-tuval-telefon', { width: 390, height: 1400 }, 'light']]) {
  test(`görüntü: ${ad}`, async ({ page }) => {
    await page.setViewportSize(boyut)
    await page.emulateMedia({ colorScheme: tema, reducedMotion: 'reduce' })
    await page.clock.setFixedTime(new Date('2026-12-24T18:00:00+03:00'))
    await page.route('**/geocoding-api.open-meteo.com/**', r => r.fulfill({ json: { results: [{ latitude: 41, longitude: 29 }] }, headers: { 'access-control-allow-origin': '*' } }))
    const gunler = Array.from({ length: 7 }, (_, i) => `2026-12-${24 + i}`)
    await page.route('**/api.open-meteo.com/**', r => r.fulfill({ headers: { 'access-control-allow-origin': '*' }, json: { current: { temperature_2m: 9.4, weather_code: 2 }, daily: { time: gunler, weather_code: [2, 61, 3, 0, 71, 95, 45], temperature_2m_max: [11, 10, 9, 12, 4, 7, 8], temperature_2m_min: [6, 5, 4, 5, -1, 2, 3] } } }))
    await page.addInitScript(k => { localStorage['tuval:oturum'] = 'yiğit'; localStorage['tuval:kutular:yiğit'] = k }, JSON.stringify(SABIT))
    await page.goto('/')
    await expect(page.locator('.gunler li')).toHaveCount(7)
    await page.evaluate(() => document.fonts.ready)
    await page.locator('#istek').blur()
    await expect(page).toHaveScreenshot(`${ad}.png`)
  })
}
