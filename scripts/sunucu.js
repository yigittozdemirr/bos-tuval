// Yerel geliştirme sunucusu: public/ + Vercel fonksiyonunun aynısı.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { POST } from '../api/niyet.js'

const KOK = fileURLToPath(new URL('../public', import.meta.url))
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' }
const { headers: [{ headers: BASLIKLAR }] } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'))
const port = Number(process.env.PORT ?? 8030)

createServer(async (req, res) => {
  const yol = new URL(req.url, 'http://yerel').pathname
  for (const { key, value } of BASLIKLAR) res.setHeader(key, value)
  if (yol === '/api/niyet' && req.method === 'POST') {
    const r = await POST(new Request('http://yerel/api/niyet', { method: 'POST', body: req, duplex: 'half' }))
    res.writeHead(r.status, { 'content-type': 'application/json; charset=utf-8' })
    return res.end(await r.text())
  }
  const dosya = normalize(join(KOK, yol === '/' ? 'index.html' : decodeURIComponent(yol)))
  if (!dosya.startsWith(KOK + sep)) return res.writeHead(404).end()
  try {
    const icerik = await readFile(dosya)
    res.writeHead(200, { 'content-type': TUR[extname(dosya)] ?? 'application/octet-stream' }).end(icerik)
  } catch { res.writeHead(404).end('Bulunamadı') }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}  LLM: ${process.env.GEMINI_API_KEY ? 'açık' : 'kapalı'}`))
