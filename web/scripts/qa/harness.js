// Revisión de la interfaz: abre cada página en un iframe del tamaño pedido, la lleva por sus estados
// y corre detect.js en cada uno, más dos chequeos de geometría: el tablero cabe entero en la primera vista
// y la tarjeta de resultado no lo tapa ni deja nada fuera. Devuelve { "ancho x alto página/estado": [hallazgos] }; {} es limpio.
//
// Estados que recorre:
//   jugar      inicio · con pistas tras dos jugadas · victoria contra Azar · derrota contra VictorIA V5
//              (el texto de resultado más largo) · revisión con el Oráculo
//   arena      durante una partida a 0,15 s por jugada (muestreo cada 250 ms, incluye textos a medio
//              desvanecer) · al terminar
//   laboratorio, como-funciona   tras desplazar hasta el final (las animaciones al entrar en vista)
//
// Uso (ver docs/INTERFAZ.md):
//   npm run qa                         compila, copia estos scripts a dist/ y sirve en :5198
//   en DevTools, con localhost:5198/jugar abierto:
//     eval(await fetch('/harness.js').then(r => r.text()))
//     document.body.innerHTML = ''
//     await __qa([[1707, 825], [1280, 720]])
// Los tamaños de teléfono se revisan con emulación táctil activa (la página cambia con pointer: coarse).
// Cada tamaño tarda unos 50 s: pasar dos o tres por llamada.
window.__qa = async (sizes) => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const src = (await fetch('/detect.js').then((r) => r.text())).replace(
    "el.closest('svg, .sr-only, script, style')",
    "el.closest('svg, .sr-only, script, style') || (el.closest('h1') && el.closest('h1').getBoundingClientRect().width <= 1)",
  )
  const out = {}
  const faded = (d, win) => {
    const r = []
    for (const el of d.querySelectorAll('main p, main span, main dd, main dt, main h2')) {
      if (!el.textContent.trim() || el.closest('[aria-hidden="true"]')) continue
      let o = 1
      for (let e = el; e && e !== d.body; e = e.parentElement) o *= +win.getComputedStyle(e).opacity
      if (o > 0.04 && o < 0.9) r.push('A MEDIO DESVANECER "' + el.textContent.trim().slice(0, 30) + '"')
    }
    return r
  }
  // geometría que el detector de texto no ve: el tablero entero en la primera vista y la tarjeta de resultado sin taparlo
  const geometry = (d, win) => {
    const r = []
    const board = d.querySelector('svg[aria-label="Tablero de Conecta 4"]')
    if (!board) return r
    const b = board.getBoundingClientRect()
    // en el teléfono las pestañas inferiores fijas tapan el final de la vista
    const nav = [...d.querySelectorAll('nav')].find((n) => win.getComputedStyle(n).position === 'fixed' && n.getBoundingClientRect().height > 0)
    const limit = nav ? nav.getBoundingClientRect().top : win.innerHeight
    if (b.bottom > limit + 1) r.push(`EL TABLERO NO CABE: termina en ${Math.round(b.bottom)} px y la vista útil en ${Math.round(limit)} px`)
    // la tarjeta visible (con el teléfono acostado va en la columna derecha, junto al tablero)
    const card = [...d.querySelectorAll('.surface')].find((s) => /Revancha/.test(s.textContent) && s.getBoundingClientRect().height > 0)
    if (card) {
      const c = card.getBoundingClientRect()
      const ox = Math.min(c.right, b.right) - Math.max(c.left, b.left)
      const oy = Math.min(c.bottom, b.bottom) - Math.max(c.top, b.top)
      if (ox > 1 && oy > 1) r.push(`LA TARJETA DE RESULTADO TAPA ${Math.round(oy)} px DEL TABLERO`)
      for (const el of card.querySelectorAll('*')) {
        const e = el.getBoundingClientRect()
        if (e.width && (e.left < c.left - 0.5 || e.right > c.right + 0.5 || e.top < c.top - 0.5 || e.bottom > c.bottom + 0.5)) {
          r.push(`SE SALE DE LA TARJETA DE RESULTADO: <${el.tagName.toLowerCase()}> "${el.textContent.trim().slice(0, 30)}"`)
          break
        }
      }
    }
    return r
  }
  for (const [w, h] of sizes)
    for (const route of ['jugar', 'arena', 'laboratorio', 'como-funciona']) {
      const f = document.createElement('iframe')
      f.style.cssText = `width:${w}px;height:${h}px;border:0;position:absolute;left:0;top:0`
      f.src = '/' + route
      document.body.appendChild(f)
      await new Promise((res) => (f.onload = res))
      await wait(1200)
      const d = f.contentDocument
      const win = f.contentWindow
      const btn = (re) => [...d.querySelectorAll('button')].find((b) => re.test(b.textContent) && b.offsetParent)
      const add = (k, v) => {
        if (v.length) out[`${w}x${h} ${k}`] = [...new Set([...(out[`${w}x${h} ${k}`] || []), ...v])]
      }
      try {
        if (route === 'arena') {
          ;[...d.querySelectorAll('button')].find((b) => /0,15/.test(b.textContent)).click()
          btn(/Empezar/).click()
          for (let i = 0; i < 24; i++) {
            await wait(250)
            add(
              'arena/jugando',
              win
                .eval(src)
                .filter((x) => !x.startsWith('SIN MARGEN'))
                .concat(faded(d, win)),
            )
            if (btn(/Otra partida/)) break
          }
          for (let i = 0; i < 150 && !btn(/Otra partida/); i++) await wait(100)
          await wait(1500)
          add('arena/final', win.eval(src).concat(geometry(d, win)))
        } else if (route === 'jugar') {
          add('jugar/inicio', win.eval(src).concat(geometry(d, win)))
          d.querySelector('[role=switch]').click()
          const cols = () => [...d.querySelectorAll('[aria-label^="Jugar en la columna"]')]
          const turn = async () => {
            for (let i = 0; i < 100 && !cols().some((b) => !b.disabled) && !btn(/Revancha/); i++) await wait(100)
          }
          for (const c of [3, 2]) {
            await turn()
            cols()[c].click()
            await wait(250)
          }
          await turn()
          await wait(1500)
          add('jugar/pistas', win.eval(src))
          ;[...d.querySelectorAll('button[aria-pressed]')].find((b) => /Azar/.test(b.textContent) && b.offsetParent).click()
          await wait(400)
          for (let k = 0; k < 30 && !btn(/Revancha/); k++) {
            await turn()
            const free = cols().filter((b) => !b.disabled)
            if (!free.length) break
            free[0].click()
            await wait(250)
          }
          await wait(1800)
          add('jugar/resultado', win.eval(src).concat(geometry(d, win)))
          // derrota contra VictorIA V5: el texto de resultado más largo, con récord
          btn(/Revancha/)?.click()
          await wait(600)
          ;[...d.querySelectorAll('button[aria-pressed]')].find((b) => /VictorIA V5/.test(b.textContent) && b.offsetParent).click()
          ;[...d.querySelectorAll('button')].find((b) => /^0,5 s$/.test(b.textContent.trim()) && b.offsetParent).click()
          await wait(400)
          for (let k = 0; k < 30 && !btn(/Revancha/); k++) {
            await turn()
            const free = cols().filter((b) => !b.disabled)
            if (!free.length) break
            free[0].click()
            await wait(250)
          }
          await wait(2200)
          add('jugar/derrota', win.eval(src).concat(geometry(d, win)))
          const rev = btn(/Revisar/)
          if (rev) {
            rev.click()
            await wait(6000)
            add('jugar/revision', win.eval(src))
          }
        } else {
          for (let y = 0; y < d.body.scrollHeight; y += 300) {
            win.scrollTo(0, y)
            await wait(100)
          }
          await wait(900)
          add(route, win.eval(src))
        }
      } catch (e) {
        out[`${w}x${h} ${route} ERROR`] = [String(e)]
      }
      f.remove()
    }
  return out
}
