// Revisión de la interfaz en local, sin ventana: sirve dist/, abre Chrome headless y corre harness.js en cada tamaño.
// Termina con código 1 si hay hallazgos. No usa dependencias: habla con Chrome por el protocolo de DevTools.
//
//   npm run qa:check                       compila y revisa los 11 tamaños (unos 10 minutos)
//   npm run qa:check -- 1707x825 390x844   solo esos tamaños
//
// Chrome se busca en las rutas habituales; CHROME_PATH lo fija a mano.

import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const web = join(here, '..', '..')
const PORT = 5199
const BASE = `http://localhost:${PORT}`

/** Tamaños de referencia (docs/INTERFAZ.md). `touch` activa pointer: coarse, que cambia la página. */
const SIZES = [
  { w: 1707, h: 825 },
  { w: 1568, h: 758 },
  { w: 1280, h: 720 },
  { w: 1366, h: 768 },
  { w: 1440, h: 900 },
  { w: 1920, h: 1080 },
  { w: 1024, h: 768 },
  { w: 390, h: 844, touch: true },
  { w: 360, h: 740, touch: true },
  { w: 844, h: 390, touch: true },
  { w: 820, h: 1180, touch: true },
]

const wanted = process.argv.slice(2)
const sizes = wanted.length ? SIZES.filter((s) => wanted.includes(`${s.w}x${s.h}`)) : SIZES
if (!sizes.length) {
  console.error(`Ningún tamaño coincide con ${wanted.join(', ')}. Disponibles: ${SIZES.map((s) => `${s.w}x${s.h}`).join(', ')}`)
  process.exit(2)
}

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ]
  const found = candidates.find((p) => p && existsSync(p))
  if (!found) throw new Error('No encontré Chrome. Indica la ruta con CHROME_PATH.')
  return found
}

async function waitFor(url, ms) {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).ok) return
    } catch {
      // aún no responde
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`${url} no respondió en ${ms / 1000} s`)
}

/** Cliente mínimo del protocolo de DevTools sobre el WebSocket nativo de Node. */
function connect(wsUrl) {
  const ws = new WebSocket(wsUrl)
  let id = 0
  const pending = new Map()
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(ev.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(msg.error.message))
      else resolve(msg.result)
    }
  })
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const n = ++id
      pending.set(n, { resolve, reject })
      ws.send(JSON.stringify({ id: n, method, params, sessionId }))
    })
  return new Promise((resolve, reject) => {
    ws.addEventListener('open', () => resolve({ send, close: () => ws.close() }))
    ws.addEventListener('error', () => reject(new Error('No pude conectar con Chrome')))
  })
}

function launchChrome() {
  const profile = mkdtempSync(join(tmpdir(), 'victoria-qa-'))
  const chrome = spawn(
    findChrome(),
    ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--window-size=1920,1100', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  )
  const ws = new Promise((resolve, reject) => {
    let buf = ''
    chrome.stderr.on('data', (chunk) => {
      buf += chunk
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/)
      if (m) resolve(m[1])
    })
    chrome.on('exit', (code) => reject(new Error(`Chrome se cerró al arrancar (código ${code})`)))
  })
  return { chrome, profile, ws }
}

async function main() {
  // los scripts de revisión se sirven junto al build
  for (const f of ['detect.js', 'harness.js']) copyFileSync(join(here, f), join(web, 'dist', f))

  const server = spawn(process.execPath, [join(web, 'node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], { cwd: web, stdio: 'ignore' })
  const { chrome, profile, ws } = launchChrome()
  let cdp
  try {
    await waitFor(`${BASE}/harness.js`, 30000)
    cdp = await connect(await ws)
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' })
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true })
    const page = (method, params) => cdp.send(method, params, sessionId)

    const findings = {}
    const started = Date.now()
    for (const s of sizes) {
      const label = `${s.w}x${s.h}${s.touch ? ' (táctil)' : ''}`
      process.stdout.write(`${label.padEnd(20)}`)
      const t0 = Date.now()
      // la página de afuera solo aloja el iframe del tamaño pedido; la emulación táctil la heredan los iframes
      await page('Emulation.setDeviceMetricsOverride', { width: s.touch ? 1000 : 1920, height: s.touch ? 1300 : 1100, deviceScaleFactor: 1, mobile: !!s.touch })
      await page('Emulation.setTouchEmulationEnabled', s.touch ? { enabled: true, maxTouchPoints: 5 } : { enabled: false })
      await page('Page.navigate', { url: `${BASE}/jugar` })
      await new Promise((r) => setTimeout(r, 1500))
      // la página cambia con pointer: coarse; si la emulación no tomó, la revisión no vale
      const coarse = await page('Runtime.evaluate', { expression: "matchMedia('(pointer: coarse)').matches", returnByValue: true })
      if (coarse.result.value !== !!s.touch) throw new Error(`La emulación táctil no se aplicó en ${label}`)
      const { result, exceptionDetails } = await page('Runtime.evaluate', {
        expression: `(async () => {
          eval(await fetch('/harness.js').then((r) => r.text()))
          document.body.innerHTML = ''
          return JSON.stringify(await __qa([[${s.w}, ${s.h}]]))
        })()`,
        awaitPromise: true,
        returnByValue: true,
      })
      if (exceptionDetails) throw new Error(`La revisión falló en ${label}: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`)
      const found = JSON.parse(result.value)
      const n = Object.values(found).reduce((a, v) => a + v.length, 0)
      console.log(`${n ? `${n} hallazgos` : 'limpio'}  (${Math.round((Date.now() - t0) / 1000)} s)`)
      Object.assign(findings, found)
    }

    const keys = Object.keys(findings)
    console.log(`\n${sizes.length} ${sizes.length === 1 ? 'tamaño' : 'tamaños'} en ${Math.round((Date.now() - started) / 1000)} s.`)
    if (!keys.length) {
      console.log('Sin hallazgos: textos dentro de sus tarjetas, con margen, sin recortes ni encimados; el tablero cabe y la tarjeta de resultado no lo tapa.')
      return 0
    }
    for (const k of keys) {
      console.log(`\n${k}`)
      for (const x of findings[k]) console.log(`  ${x}`)
    }
    return 1
  } finally {
    cdp?.close()
    chrome.kill()
    server.kill()
    // Chrome suelta su perfil un momento después de cerrarse
    setTimeout(() => rmSync(profile, { recursive: true, force: true, maxRetries: 5 }), 500)
  }
}

main().then(
  (code) => (process.exitCode = code),
  (err) => {
    console.error(err.message)
    process.exitCode = 2
  },
)
