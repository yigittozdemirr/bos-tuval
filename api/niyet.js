// POST /api/niyet: Gemini anahtarı yalnızca burada, sunucu ortam değişkeninde durur.
import { NiyetHatasi, kararVer } from '../lib/niyet.js'

const DAKIKADA = 12
const EN_BUYUK_GOVDE = 60_000
const sayac = new Map()

// shortcut: sayaç tek sunucu örneğinin belleğinde, trafik artarsa Vercel KV gibi ortak bir depoya taşınmalı.
function sinirAsildi(ip) {
  const dakika = Math.floor(Date.now() / 60_000)
  const kayit = sayac.get(ip)
  if (kayit?.dakika === dakika) return ++kayit.adet > DAKIKADA
  if (sayac.size > 1000) sayac.clear()
  sayac.set(ip, { dakika, adet: 1 })
  return false
}

const yanit = (durum, govde) => Response.json(govde, { status: durum, headers: { 'cache-control': 'no-store' } })

export async function POST(request) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'yerel'
    if (sinirAsildi(ip)) throw new NiyetHatasi(429, 'Çok hızlı gidiyoruz. Bir dakika sonra tekrar dene.')
    const ham = await request.text()
    if (ham.length > EN_BUYUK_GOVDE) throw new NiyetHatasi(413, 'Tuval bir istekte gönderilemeyecek kadar büyüdü. Birkaç kutu silip dene.')
    let girdi
    try { girdi = JSON.parse(ham) } catch { throw new NiyetHatasi(400, 'İstek okunamadı.') }
    const { karar } = await kararVer(girdi, { anahtar: process.env.GEMINI_API_KEY })
    return yanit(200, karar)
  } catch (e) {
    if (e instanceof NiyetHatasi) return yanit(e.durum, { hata: e.message })
    console.error(e)
    return yanit(500, { hata: 'Beklenmeyen bir sorun oldu. Tekrar dener misin?' })
  }
}
