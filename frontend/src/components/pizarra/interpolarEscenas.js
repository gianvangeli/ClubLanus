// Motor de interpolación del sistema de animación por escenas (sección 6
// de la spec): dado un array de escenas y un tiempo global (ms), calcula
// una "escena sintética" a mostrar en ese instante, moviendo jugadores y
// figuras de su posición en la escena anterior a su posición en la
// siguiente (emparejados por `id`), y mostrando/ocultando con fundido los
// elementos que aparecen o desaparecen entre una escena y otra.
//
// Con 2+ escenas, los dibujos estáticos (flechas, textos, trazos, zonas)
// NUNCA se interpretan como movimiento — solo se funden in/out entre
// escenas. La ÚNICA excepción es la animación automática de una escena
// única (ver más abajo): ahí sí, las flechas que salen de un jugador o de
// la pelota SON el movimiento, a propósito, para no tener que armar una
// segunda escena a mano solo para mover algo a lo largo de una flecha ya
// dibujada.

import { puntoEnPolilinea } from '../../utils/canchaGeometria'

// Tipos de flecha que representan una carrera/conducción (mueven al
// jugador). Una "línea" sin punta que sale de un jugador se interpreta
// como un PASE (mueve la pelota, no al jugador que la tira); "bloqueo"
// nunca mueve nada, marca una acción estática.
const TIPOS_MOVIMIENTO_JUGADOR = new Set(['flecha', 'flecha-doble', 'ondulada'])
// La pelota sí se mueve con una "línea" (representa el pase).
const TIPOS_MOVIMIENTO_FIGURA = new Set(['flecha', 'flecha-doble', 'ondulada', 'linea'])

const DURACION_AUTO_DEFAULT_MS = 3000

// Flecha "de movimiento" propia de un jugador/figura puntual (ver arriba
// qué tipos cuentan para cada uno) — cada elemento sigue como mucho UNA
// flecha (la primera que le pertenezca); no hay caminos encadenados.
const buscarFlechaDeMovimiento = (flechas, lista, id) => {
  const tipos = lista === 'jugadores' ? TIPOS_MOVIMIENTO_JUGADOR : TIPOS_MOVIMIENTO_FIGURA
  return flechas.find((f) => {
    const propia = lista === 'jugadores' ? f.origenJugadorId === id : f.origenFiguraId === id
    return propia && tipos.has(f.tipoLinea || 'flecha')
  })
}

export const tieneMovimientoAutomatico = (escena) =>
  !!escena && escena.flechas.some((f) => f.origenJugadorId || f.origenFiguraId)

// Muestras del camino ya recorrido (0..t) para dibujar la estela del
// efecto "Trayectoria" — al elemento interpolado se le agrega
// `rastroPoints` ([x1,y1,x2,y2,...], formato plano que espera Konva.Line).
const MUESTRAS_RASTRO = 12

const rastroHastaT = (puntoEnT, t) => {
  const puntos = []
  for (let i = 0; i <= MUESTRAS_RASTRO; i++) {
    const { x, y } = puntoEnT((t * i) / MUESTRAS_RASTRO)
    puntos.push(x, y)
  }
  return puntos
}

const moverSegunFlechas = (lista, elementos, flechas, t) =>
  elementos.map((el) => {
    const flecha = buscarFlechaDeMovimiento(flechas, lista, el.id)
    if (!flecha) return el
    const { x, y } = puntoEnPolilinea(flecha.points, t)
    if (!el.mostrarTrayectoria) return { ...el, x, y }
    return { ...el, x, y, rastroPoints: rastroHastaT((tt) => puntoEnPolilinea(flecha.points, tt), t) }
  })

// Anima una escena única deslizando cada jugador/pelota a lo largo de su
// propia flecha de movimiento (si tiene una) — el resto de los elementos
// (sin flecha propia, y las flechas/zonas/textos/trazos en sí) quedan tal
// cual, como guía visual mientras se mueve lo que corresponde.
export const escenaAutomatica = (escena, t) => ({
  ...escena,
  jugadores: moverSegunFlechas('jugadores', escena.jugadores, escena.flechas, t),
  figuras: moverSegunFlechas('figuras', escena.figuras, escena.flechas, t),
})

const lerp = (a, b, t) => a + (b - a) * t
const ease = (t) => t // lineal por ahora; queda como punto de ajuste fino

const construirMapa = (lista) => Object.fromEntries(lista.map((el) => [el.id, el]))

// Interpola listas "posicionales" (x,y): jugadores y figuras.
function interpolarListaPosicional(anterior, siguiente, t) {
  const mapaAnt = construirMapa(anterior)
  const mapaSig = construirMapa(siguiente)
  const ids = new Set([...anterior.map((e) => e.id), ...siguiente.map((e) => e.id)])
  const resultado = []
  ids.forEach((id) => {
    const a = mapaAnt[id]
    const b = mapaSig[id]
    if (a && b) {
      const x = lerp(a.x, b.x, t)
      const y = lerp(a.y, b.y, t)
      const rotacion = lerp(a.rotacion || 0, b.rotacion || 0, t)
      const rastroPoints = b.mostrarTrayectoria ? rastroHastaT((tt) => ({ x: lerp(a.x, b.x, tt), y: lerp(a.y, b.y, tt) }), t) : undefined
      resultado.push({ ...b, x, y, rotacion, ...(rastroPoints ? { rastroPoints } : {}) })
    } else if (b) {
      resultado.push({ ...b, opacity: t }) // aparece: fade in
    } else if (a) {
      resultado.push({ ...a, opacity: 1 - t }) // desaparece: fade out
    }
  })
  return resultado
}

// Listas "estáticas" (con `points` o geometría propia): solo fade in/out,
// sin morphing de forma.
function interpolarListaEstatica(anterior, siguiente, t) {
  const mapaAnt = construirMapa(anterior)
  const mapaSig = construirMapa(siguiente)
  const ids = new Set([...anterior.map((e) => e.id), ...siguiente.map((e) => e.id)])
  const resultado = []
  ids.forEach((id) => {
    const a = mapaAnt[id]
    const b = mapaSig[id]
    if (a && b) resultado.push(b)
    else if (b) resultado.push({ ...b, opacity: t })
    else if (a) resultado.push({ ...a, opacity: 1 - t })
  })
  return resultado
}

export const duracionTotalMs = (escenas) => {
  if (escenas.length === 1) {
    return tieneMovimientoAutomatico(escenas[0]) ? (escenas[0].duracionTransicionMs || DURACION_AUTO_DEFAULT_MS) : 0
  }
  return escenas.slice(1).reduce((acc, e) => acc + (e.duracionTransicionMs || 1500), 0)
}

// tGlobalMs: tiempo transcurrido desde el arranque de la animación completa.
export function escenaInterpolada(escenas, tGlobalMs) {
  if (escenas.length === 0) return null
  if (escenas.length === 1) {
    const escena = escenas[0]
    if (!tieneMovimientoAutomatico(escena)) return escena
    const duracion = escena.duracionTransicionMs || DURACION_AUTO_DEFAULT_MS
    const t = ease(Math.max(0, Math.min(1, tGlobalMs / duracion)))
    return escenaAutomatica(escena, t)
  }

  let acumulado = 0
  for (let i = 1; i < escenas.length; i++) {
    const duracion = escenas[i].duracionTransicionMs || 1500
    if (tGlobalMs <= acumulado + duracion || i === escenas.length - 1) {
      const t = ease(Math.max(0, Math.min(1, (tGlobalMs - acumulado) / duracion)))
      const anterior = escenas[i - 1]
      const siguiente = escenas[i]
      return {
        ...siguiente,
        jugadores: interpolarListaPosicional(anterior.jugadores, siguiente.jugadores, t),
        figuras: interpolarListaPosicional(anterior.figuras, siguiente.figuras, t),
        flechas: interpolarListaEstatica(anterior.flechas, siguiente.flechas, t),
        textos: interpolarListaEstatica(anterior.textos, siguiente.textos, t),
        trazos: interpolarListaEstatica(anterior.trazos, siguiente.trazos, t),
        zonas: interpolarListaEstatica(anterior.zonas, siguiente.zonas, t),
        imagenes: interpolarListaEstatica(anterior.imagenes, siguiente.imagenes, t),
        conectores: interpolarListaEstatica(anterior.conectores || [], siguiente.conectores || [], t),
        resaltos: interpolarListaEstatica(anterior.resaltos || [], siguiente.resaltos || [], t),
      }
    }
    acumulado += duracion
  }
  return escenas[escenas.length - 1]
}
