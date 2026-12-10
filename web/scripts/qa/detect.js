// Detector de defectos de texto en la página actual. Devuelve una lista de hallazgos (vacía = limpio).
// Lo usa harness.js; también se puede pegar tal cual en la consola de DevTools.
//
//   FUERA DE PANTALLA   el texto pasa del borde de la ventana
//   RECORTADO           el texto no cabe y se corta con «…» u overflow oculto
//   SE SALE             el texto pasa del borde de su tarjeta, botón o etiqueta
//   SIN MARGEN          el texto queda pegado al borde: tarjetas (.surface) piden 12 px por lado;
//                       botones, chips y etiquetas 6 px a los lados y 2 px arriba y abajo
//   ENCIMADOS           dos textos ocupan el mismo lugar
//
// Se ignora lo que no se ve: texto invisible o transparente, .sr-only, y lo que queda fuera de un
// contenedor desplazable (carruseles, la matriz del Laboratorio). El encabezado fijo y las pestañas
// inferiores se superponen al contenido al desplazar por diseño: no cuentan como texto encimado.
;(() => {
  const out = []
  const vw = document.documentElement.clientWidth
  const label = (el) => {
    const t = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
    return `<${el.tagName.toLowerCase()}.${(el.className?.baseVal ?? el.className ?? '').toString().split(' ').slice(0, 4).join('.')}> "${t}"`
  }
  const isBox = (el) => {
    const cs = getComputedStyle(el)
    if (el === document.body || el === document.documentElement) return false
    if (
      ['BUTTON', 'SELECT', 'TD', 'TH', 'LI', 'A'].includes(el.tagName) &&
      (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || cs.boxShadow !== 'none' || parseFloat(cs.borderTopWidth) > 0)
    )
      return true
    if (el.classList.contains('surface')) return true
    if (cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && el.getBoundingClientRect().height > 20) return true
    if (cs.boxShadow !== 'none' && el.getBoundingClientRect().height > 20) return true
    // un recorte de texto (truncate) no es una caja: sube a la tarjeta que lo contiene
    if ((cs.overflowX !== 'visible' || cs.overflowY !== 'visible') && (el.clientHeight > 40 || cs.overflowX === 'auto')) return true
    return false
  }
  const texts = []
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    const n = walker.currentNode
    if (!n.textContent.trim()) continue
    const el = n.parentElement
    if (!el || el.closest('svg, .sr-only, script, style')) continue
    const cs = getComputedStyle(el)
    if (cs.visibility === 'hidden') continue
    let op = 1
    for (let e = el; e && e !== document.body; e = e.parentElement) op *= +getComputedStyle(e).opacity
    if (op < 0.05) continue
    const r = document.createRange()
    r.selectNodeContents(n)
    // recorta contra los contenedores con overflow (carruseles, tablas desplazables): lo que queda fuera no se ve
    let clip = { left: -1e9, top: -1e9, right: 1e9, bottom: 1e9 }
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
      const o = getComputedStyle(e)
      if (o.overflowX !== 'visible' || o.overflowY !== 'visible') {
        const c = e.getBoundingClientRect()
        clip = { left: Math.max(clip.left, c.left), top: Math.max(clip.top, c.top), right: Math.min(clip.right, c.right), bottom: Math.min(clip.bottom, c.bottom) }
      }
    }
    const rects = [...r.getClientRects()]
      .map((x) => {
        const left = Math.max(x.left, clip.left),
          right = Math.min(x.right, clip.right),
          top = Math.max(x.top, clip.top),
          bottom = Math.min(x.bottom, clip.bottom)
        return { left, right, top, bottom, width: right - left, height: bottom - top, clipped: right < x.right - 0.5 || left > x.left + 0.5 }
      })
      .filter((x) => x.width > 0 && x.height > 0)
    if (!rects.length) continue
    texts.push({ el, rects, text: n.textContent.trim().slice(0, 40) })
  }
  for (const { el, rects, text } of texts) {
    for (const x of rects) if (x.right > vw + 0.5 || x.left < -0.5) out.push(`FUERA DE PANTALLA "${text}" ${Math.round(x.left)}..${Math.round(x.right)}`)
    // recortado con «…» o con overflow oculto: se revisa siempre, esté o no dentro de una tarjeta
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible') out.push(`RECORTADO "${text}" (${el.clientWidth}/${el.scrollWidth})`)
    let box = el
    while (box && !isBox(box)) box = box.parentElement
    if (!box) continue
    const b = box.getBoundingClientRect()
    const cs = getComputedStyle(box)
    const scroller = cs.overflowX === 'auto' || cs.overflowX === 'scroll'
    for (const x of rects) {
      const over = Math.max(b.left - x.left, x.right - b.right, b.top - x.top, x.bottom - b.bottom)
      if (over > 1 && !scroller) out.push(`SE SALE ${Math.round(over)}px "${text}" de ${label(box)}`)
      else if (!scroller && !['TD', 'TH'].includes(box.tagName) && b.width > 40) {
        // tarjeta: 12 px por los cuatro lados; botón, ficha o etiqueta: 6 px a los lados y 2 px arriba y abajo
        const card = box.classList.contains('surface')
        const gx = Math.min(x.left - b.left, b.right - x.right)
        const gy = Math.min(x.top - b.top, b.bottom - x.bottom)
        const needX = card ? 12 : 6
        const needY = card ? 12 : 2
        if (gx < needX - 0.5) out.push(`SIN MARGEN LATERAL ${Math.round(gx)}px (mín ${needX}) "${text}" en ${label(box)}`)
        if (gy < needY - 0.5) out.push(`SIN MARGEN VERTICAL ${Math.round(gy)}px (mín ${needY}) "${text}" en ${label(box)}`)
      }
    }
  }
  // encabezado y pestañas inferiores: fijos sobre el contenido que se desplaza
  const pinned = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const p = getComputedStyle(e).position
      if (p === 'fixed' || p === 'sticky') return e
    }
    return null
  }
  for (const t of texts) t.pin = pinned(t.el)
  for (let i = 0; i < texts.length; i++)
    for (let j = i + 1; j < texts.length; j++) {
      const A = texts[i],
        B = texts[j]
      if (A.el === B.el || A.el.contains(B.el) || B.el.contains(A.el)) continue
      if (A.pin !== B.pin) continue
      for (const a of A.rects)
        for (const c of B.rects) {
          const ix = Math.min(a.right, c.right) - Math.max(a.left, c.left)
          const iy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top)
          if (ix > 2 && iy > 3) out.push(`ENCIMADOS "${A.text}" / "${B.text}"`)
        }
    }
  return [...new Set(out)]
})()
