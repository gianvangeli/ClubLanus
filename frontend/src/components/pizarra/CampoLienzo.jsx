import { useEffect, useRef, useState } from 'react'
import Konva from 'konva'
import { Stage, Layer, Rect, Line, Circle, Ellipse, Arrow, Text, Group, Arc, Path, Transformer, Image as ImagenKonva } from 'react-konva'
import { puntosBarraBloqueo, puntosRombo } from '../../utils/canchaGeometria'
import { DEFINICIONES_GRID } from './grillas/definicionesGrid'
import { renderFiguraEquipamiento } from './equipamiento/iconos'

// Tipos de zona con geometría x/y/width/height (el "forma libre"/polígono
// queda fuera: son puntos sueltos sin caja delimitadora, no tiene sentido
// redimensionar con el mismo mecanismo — la spec lo marca como opcional).
const ZONA_REDIMENSIONABLE = new Set(['rectangulo', 'ovalo', 'rombo', 'hexagono'])

export const ANCHO = 460

export const CAMPOS = {
  completa: { alto: 690, mitad: false },
  media: { alto: 370, mitad: true },
}

// Paleta de cancha — cada color trae un tono "oscuro" hermano (mismo matiz,
// ~12% más oscuro, elegido a mano) para el patrón de césped rayado/
// cuadriculado/diagonal (ver generarPatronCesped en canchaGeometria.js).
// Exportado: PizarraTactica.jsx lo reusa para generar el patrón sin
// duplicar los hex acá y allá.
export const COLORES_CAMPO = {
  verde: { fondo: '#2f8f4e', fondoOscuro: '#287942', linea: 'rgba(255,255,255,0.85)' },
  blanco: { fondo: '#fbf7f4', fondoOscuro: '#efe8e3', linea: 'rgba(122,18,48,0.45)' },
  azul: { fondo: '#1d6fa5', fondoOscuro: '#185c88', linea: 'rgba(255,255,255,0.85)' },
  gris: { fondo: '#3d4148', fondoOscuro: '#33363c', linea: 'rgba(255,255,255,0.8)' },
}

const AREA_ANCHO = 285
const AREA_ALTO = 110
const AREA_CHICA_ANCHO = 132
const AREA_CHICA_ALTO = 40
const RADIO_CIRCULO = 60
const PUNTO_PENAL = 76
const RADIO_CORNER = 11
const ANGULO_ARCO = (Math.asin((AREA_ALTO - PUNTO_PENAL) / RADIO_CIRCULO) * 180) / Math.PI

// Rotación del arco según de qué lado está el arco/goal al que pertenece
// — 'arriba'/'abajo' para la cancha parada (orientación vertical, default),
// 'izquierda'/'derecha' para la cancha acostada (orientación horizontal).
const ROTACION_ARCO_AREA = {
  arriba: ANGULO_ARCO,
  abajo: 180 + ANGULO_ARCO,
  izquierda: ANGULO_ARCO - 90,
  derecha: 90 + ANGULO_ARCO,
}

function ArcoArea({ x, y, orientacion, color }) {
  const rotacion = ROTACION_ARCO_AREA[orientacion]
  return (
    <Arc
      x={x}
      y={y}
      innerRadius={RADIO_CIRCULO}
      outerRadius={RADIO_CIRCULO}
      angle={180 - ANGULO_ARCO * 2}
      rotation={rotacion}
      stroke={color}
      strokeWidth={2}
    />
  )
}

function ArcosCorner({ w, h, color }) {
  return (
    <>
      <Arc x={4} y={4} innerRadius={RADIO_CORNER} outerRadius={RADIO_CORNER} angle={90} rotation={0} stroke={color} strokeWidth={2} />
      <Arc x={w - 4} y={4} innerRadius={RADIO_CORNER} outerRadius={RADIO_CORNER} angle={90} rotation={90} stroke={color} strokeWidth={2} />
      <Arc x={w - 4} y={h - 4} innerRadius={RADIO_CORNER} outerRadius={RADIO_CORNER} angle={90} rotation={180} stroke={color} strokeWidth={2} />
      <Arc x={4} y={h - 4} innerRadius={RADIO_CORNER} outerRadius={RADIO_CORNER} angle={90} rotation={270} stroke={color} strokeWidth={2} />
    </>
  )
}

function LineasCampo({ tipo, alto, color }) {
  const w = ANCHO
  const h = alto
  const lineas = []
  lineas.push(<Rect key="borde" x={4} y={4} width={w - 8} height={h - 8} stroke={color} strokeWidth={2} />)
  lineas.push(<ArcosCorner key="corners" w={w} h={h} color={color} />)

  if (tipo === 'completa') {
    lineas.push(<Line key="medio" points={[4, h / 2, w - 4, h / 2]} stroke={color} strokeWidth={2} />)
    lineas.push(<Circle key="circulo" x={w / 2} y={h / 2} radius={RADIO_CIRCULO} stroke={color} strokeWidth={2} />)
    lineas.push(<Circle key="puntomedio" x={w / 2} y={h / 2} radius={2.5} fill={color} />)
    lineas.push(<Rect key="areaSup" x={w / 2 - AREA_ANCHO / 2} y={4} width={AREA_ANCHO} height={AREA_ALTO} stroke={color} strokeWidth={2} />)
    lineas.push(<Rect key="areaChicaSup" x={w / 2 - AREA_CHICA_ANCHO / 2} y={4} width={AREA_CHICA_ANCHO} height={AREA_CHICA_ALTO} stroke={color} strokeWidth={2} />)
    lineas.push(<Circle key="puntoSup" x={w / 2} y={4 + PUNTO_PENAL} radius={2.5} fill={color} />)
    lineas.push(<ArcoArea key="arcoSup" x={w / 2} y={4 + PUNTO_PENAL} orientacion="arriba" color={color} />)
    lineas.push(<Rect key="areaInf" x={w / 2 - AREA_ANCHO / 2} y={h - 4 - AREA_ALTO} width={AREA_ANCHO} height={AREA_ALTO} stroke={color} strokeWidth={2} />)
    lineas.push(<Rect key="areaChicaInf" x={w / 2 - AREA_CHICA_ANCHO / 2} y={h - 4 - AREA_CHICA_ALTO} width={AREA_CHICA_ANCHO} height={AREA_CHICA_ALTO} stroke={color} strokeWidth={2} />)
    lineas.push(<Circle key="puntoInf" x={w / 2} y={h - 4 - PUNTO_PENAL} radius={2.5} fill={color} />)
    lineas.push(<ArcoArea key="arcoInf" x={w / 2} y={h - 4 - PUNTO_PENAL} orientacion="abajo" color={color} />)
  } else {
    lineas.push(<Rect key="areaSup" x={w / 2 - AREA_ANCHO / 2} y={4} width={AREA_ANCHO} height={AREA_ALTO} stroke={color} strokeWidth={2} />)
    lineas.push(<Rect key="areaChicaSup" x={w / 2 - AREA_CHICA_ANCHO / 2} y={4} width={AREA_CHICA_ANCHO} height={AREA_CHICA_ALTO} stroke={color} strokeWidth={2} />)
    lineas.push(<Circle key="puntoSup" x={w / 2} y={4 + PUNTO_PENAL} radius={2.5} fill={color} />)
    lineas.push(<ArcoArea key="arcoSup" x={w / 2} y={4 + PUNTO_PENAL} orientacion="arriba" color={color} />)
    lineas.push(<Circle key="circulo" x={w / 2} y={h - 4} radius={RADIO_CIRCULO} stroke={color} strokeWidth={2} />)
  }
  return <>{lineas}</>
}

// Cancha completa "acostada" (orientación horizontal): mismos elementos que
// LineasCampo, recalculados de cero para arcos a izquierda/derecha en vez
// de arriba/abajo — se escribe aparte (no se deriva rotando LineasCampo)
// para no arriesgar la versión vertical, que ya funciona. Solo aplica a
// tipo 'completa' (la cancha 'media' ya es más ancha que alta de por sí,
// no necesita acostarse).
function LineasCampoHorizontal({ ancho, alto, color }) {
  const w = ancho
  const h = alto
  const lineas = []
  lineas.push(<Rect key="borde" x={4} y={4} width={w - 8} height={h - 8} stroke={color} strokeWidth={2} />)
  lineas.push(<ArcosCorner key="corners" w={w} h={h} color={color} />)
  lineas.push(<Line key="medio" points={[w / 2, 4, w / 2, h - 4]} stroke={color} strokeWidth={2} />)
  lineas.push(<Circle key="circulo" x={w / 2} y={h / 2} radius={RADIO_CIRCULO} stroke={color} strokeWidth={2} />)
  lineas.push(<Circle key="puntomedio" x={w / 2} y={h / 2} radius={2.5} fill={color} />)
  lineas.push(<Rect key="areaIzq" x={4} y={h / 2 - AREA_ANCHO / 2} width={AREA_ALTO} height={AREA_ANCHO} stroke={color} strokeWidth={2} />)
  lineas.push(<Rect key="areaChicaIzq" x={4} y={h / 2 - AREA_CHICA_ANCHO / 2} width={AREA_CHICA_ALTO} height={AREA_CHICA_ANCHO} stroke={color} strokeWidth={2} />)
  lineas.push(<Circle key="puntoIzq" x={4 + PUNTO_PENAL} y={h / 2} radius={2.5} fill={color} />)
  lineas.push(<ArcoArea key="arcoIzq" x={4 + PUNTO_PENAL} y={h / 2} orientacion="izquierda" color={color} />)
  lineas.push(<Rect key="areaDer" x={w - 4 - AREA_ALTO} y={h / 2 - AREA_ANCHO / 2} width={AREA_ALTO} height={AREA_ANCHO} stroke={color} strokeWidth={2} />)
  lineas.push(<Rect key="areaChicaDer" x={w - 4 - AREA_CHICA_ALTO} y={h / 2 - AREA_CHICA_ANCHO / 2} width={AREA_CHICA_ALTO} height={AREA_CHICA_ANCHO} stroke={color} strokeWidth={2} />)
  lineas.push(<Circle key="puntoDer" x={w - 4 - PUNTO_PENAL} y={h / 2} radius={2.5} fill={color} />)
  lineas.push(<ArcoArea key="arcoDer" x={w - 4 - PUNTO_PENAL} y={h / 2} orientacion="derecha" color={color} />)
  return <>{lineas}</>
}

function GrillaOverlay({ grid, tipo, alto }) {
  const def = DEFINICIONES_GRID.find((g) => g.valor === grid)
  if (!def) return null
  return <>{def.lineas(ANCHO, alto, tipo)}</>
}

const PATRONES_TRAZO = { punteada: [1, 6], discontinua: [12, 7] }
const dashDeFlecha = (el) => {
  // "Puntada" (spec 5.5, Estructura) es su propio patrón de dash — corto y
  // parejo, distinto de "punteada"/"discontinua" (Estilo de trazo) — y pisa
  // al estilo elegido si están combinados (una línea no puede tener dos
  // patrones de dash a la vez).
  if (el.estructura === 'puntada') return [2, 5]
  const estilo = el.estilo || (el.punteada ? 'punteada' : 'solido')
  return estilo === 'solido' ? undefined : PATRONES_TRAZO[estilo]
}

// "Doble" (spec 5.5, Estructura): dos trazos paralelos en vez de uno, como
// pide la referencia visual ("doble línea, grosor grande"). Se aproxima
// desplazando TODOS los puntos de la línea en perpendicular a la dirección
// punta-a-punta — funciona bien para rectas y es una aproximación razonable
// para curvas (el punto de control se desplaza igual que los extremos).
const desplazarPuntosPerpendicular = (points, distancia) => {
  const n = points.length
  const dx = points[n - 2] - points[0]
  const dy = points[n - 1] - points[1]
  const largo = Math.hypot(dx, dy) || 1
  const nx = (-dy / largo) * distancia
  const ny = (dx / largo) * distancia
  const out = []
  for (let i = 0; i < n; i += 2) out.push(points[i] + nx, points[i + 1] + ny)
  return out
}

const propsRelleno = (patron, color, patronesListos) => {
  if (patron === 'liso') return { fill: color, opacity: 0.35 }
  if (patron === 'rayas') {
    const img = patronesListos?.[color]
    return img ? { fillPatternImage: img, fillPatternRepeat: 'repeat' } : { fill: color, opacity: 0.2 }
  }
  return {}
}

// Ficha "Generic Player": silueta de jugador (cabeza + camiseta) con
// número opcional, sin el concepto viejo de "equipo A/B con pechera" — cada
// ficha lleva su propio color y su propio toggle de número.
// Misma silueta de camiseta que ya existía en el editor clásico
// (CanchaEditor.jsx, JERSEY_PATH) — se duplica acá a propósito (son dos
// editores independientes, ver comentario de PizarraTactica.jsx sobre
// CanchaEditor) en vez de importar entre ellos.
const JERSEY_PATH =
  'M -5,-9 L -9,-5 L -6,-2 L -6,9 L 6,9 L 6,-2 L 9,-5 L 5,-9 L 2.5,-9 Q 0,-6 -2.5,-9 Z'

// Traza el mismo contorno que JERSEY_PATH pero con comandos de Konva.Context
// (no hay forma directa de usar un `data` de SVG como máscara de clipeo),
// para poder recortar el relleno de patrón (mitades/rayas/aros) a la forma
// de la camiseta.
const trazarJersey = (ctx) => {
  ctx.moveTo(-5, -9)
  ctx.lineTo(-9, -5)
  ctx.lineTo(-6, -2)
  ctx.lineTo(-6, 9)
  ctx.lineTo(6, 9)
  ctx.lineTo(6, -2)
  ctx.lineTo(9, -5)
  ctx.lineTo(5, -9)
  ctx.lineTo(2.5, -9)
  ctx.quadraticCurveTo(0, -6, -2.5, -9)
  ctx.closePath()
}

function TokenJugador({ color, forma, numero, mostrarNumero }) {
  const numeroTexto = mostrarNumero && (
    <Text
      text={String(numero ?? '')}
      fontSize={9}
      fontStyle="bold"
      fill="#fff"
      shadowColor="#000"
      shadowBlur={2}
      shadowOpacity={0.6}
      x={-9}
      y={-9}
      width={18}
      height={18}
      align="center"
      verticalAlign="middle"
    />
  )

  if (forma === 'circulo') {
    return (
      <>
        <Circle radius={11} fill={color} stroke="#fff" strokeWidth={1.5} />
        {numeroTexto}
      </>
    )
  }

  return (
    <>
      <Circle y={-12} radius={4.2} fill={color} stroke="#fff" strokeWidth={1.3} />
      <Group clipFunc={trazarJersey}>
        <Rect x={-10} y={-10} width={20} height={20} fill={color} />
      </Group>
      <Path data={JERSEY_PATH} stroke="#fff" strokeWidth={1.2} listening={false} />
      {numeroTexto}
    </>
  )
}

// Ícono subido por el usuario ("Elementos personalizados"): mismo
// mecanismo de carga que ImagenElemento (no hay `use-image` instalado),
// pero centrado en (0,0) y de tamaño fijo chico, para encajar en el mismo
// Group escalable/rotable que ya usa el resto del equipamiento en vez del
// pipeline de `imagenes` (que es para una sola imagen de referencia de
// fondo, no para colocar varias veces).
const LADO_FIGURA_PERSONALIZADA = 34
function FiguraPersonalizada({ src }) {
  const [img, setImg] = useState(null)
  useEffect(() => {
    let cancelado = false
    const imagen = new window.Image()
    imagen.src = src
    imagen.onload = () => !cancelado && setImg(imagen)
    return () => { cancelado = true }
  }, [src])
  if (!img) return null
  return (
    <ImagenKonva
      image={img}
      x={-LADO_FIGURA_PERSONALIZADA / 2}
      y={-LADO_FIGURA_PERSONALIZADA / 2}
      width={LADO_FIGURA_PERSONALIZADA}
      height={LADO_FIGURA_PERSONALIZADA}
    />
  )
}

function FiguraForma({ tipo, color, rotacion, src }) {
  if (tipo === 'personalizado') return <FiguraPersonalizada src={src} />
  return renderFiguraEquipamiento(tipo, color, rotacion)
}

// "Subir imagen" (spec 5.1): imagen de referencia arrastrable/redimensionable
// sobre la cancha (una captura, un logo, una formación de otra fuente). No
// hay paquete `use-image` instalado, así que se carga a mano con
// `window.Image` — el src ya viene como data URL (ver PizarraTactica,
// agregarImagenSubida), no hace falta pedirle nada al backend.
function ImagenElemento({ elemento, registrarNodo, ...propsKonva }) {
  const [img, setImg] = useState(null)
  useEffect(() => {
    let cancelado = false
    const imagen = new window.Image()
    imagen.src = elemento.src
    imagen.onload = () => !cancelado && setImg(imagen)
    return () => { cancelado = true }
  }, [elemento.src])
  if (!img) return null
  return (
    <ImagenKonva
      ref={(nodo) => nodo && registrarNodo(elemento.id, nodo)}
      image={img}
      x={elemento.x}
      y={elemento.y}
      width={elemento.width}
      height={elemento.height}
      {...propsKonva}
    />
  )
}

// Efecto "Resalto": anillo que pulsa (escala + opacidad) para marcar un
// punto puntual de la cancha (ej. dónde llega la pelota). El pulso corre
// con `Konva.Animation`, por fuera de React — no hace falta re-renderizar
// nada en cada frame, y al vivir en el mismo Stage que usan la vista
// previa y la exportación de video, el pulso queda grabado solo.
const RADIO_RESALTO = 16
function AnilloResalto({ color }) {
  const anilloRef = useRef(null)
  useEffect(() => {
    const nodo = anilloRef.current
    if (!nodo) return
    const anim = new Konva.Animation((frame) => {
      const fase = ((frame?.time || 0) % 1000) / 1000
      nodo.scale({ x: 1 + fase * 0.6, y: 1 + fase * 0.6 })
      nodo.opacity(1 - fase)
    }, nodo.getLayer())
    anim.start()
    return () => anim.stop()
  }, [])
  return (
    <>
      <Circle radius={RADIO_RESALTO * 0.55} fill={color} opacity={0.9} listening={false} />
      <Circle ref={anilloRef} radius={RADIO_RESALTO} stroke={color} strokeWidth={2.5} listening={false} />
    </>
  )
}

/**
 * Renderiza UNA escena (fotograma) de la pizarra táctica: la cancha, la
 * grilla opcional y todos los elementos (jugadores/figuras/flechas/
 * textos/trazos/zonas). Se usa tanto para edición interactiva (con
 * `editable`, callbacks de drag/click) como para renderizar cada frame
 * durante la generación de video (offscreen, `editable=false`).
 *
 * No conoce el concepto de "escenas" ni de animación — solo dibuja el
 * estado que recibe. La orquestación de escenas/interpolación vive en
 * PizarraTactica / useVideoRecorder.
 */
export default function CampoLienzo({
  stageRef,
  escena,
  campo,
  editable = false,
  herramienta = 'seleccionar',
  seleccionados = [],
  patronesListos = {},
  patronCesped = null,
  dibujoEnCurso, // { tipo:'flecha'|'zona'|'poligono'|'trazo', ...preview }
  handleCurva,
  escala = 1, // factor de escala visual (la cancha se dibuja siempre en el
  // sistema de coordenadas interno ANCHOxalto; esto solo la achica en
  // pantalla para que entre completa sin recortarse — Konva compensa la
  // escala automáticamente en getPointerPosition, así que el resto de la
  // lógica de dibujo no se entera de este número).
  onStageMouseDown,
  onStageMouseMove,
  onStageMouseUp,
  onStageDblClick,
  onClickElemento,
  onHoverBorrar,
  onMoverElemento,
  onArrastrarHandleCurva,
  onEditarTexto,
  onEditarNumero,
  onRotarFigura,
  onRedimensionarFigura,
  onRedimensionarZona,
  onRedimensionarImagen,
  onRotarJugador,
}) {
  const alto = CAMPOS[campo.tipo]?.alto ?? CAMPOS.completa.alto
  const coloresCampo = COLORES_CAMPO[campo.color] || COLORES_CAMPO.blanco
  // Cancha "acostada": solo tiene sentido para la cancha entera (la mitad
  // ya es más ancha que alta) — el lienzo completo (ancho/alto/fondo/
  // líneas) se calcula con los ejes invertidos, ver también PizarraTactica.jsx
  // (mide el contenedor con este mismo criterio para la escala).
  const horizontal = campo.tipo === 'completa' && campo.orientacion === 'horizontal'
  const anchoEfectivo = horizontal ? alto : ANCHO
  const altoEfectivo = horizontal ? ANCHO : alto
  const estaSeleccionado = (lista, id) => seleccionados.some((s) => s.lista === lista && s.id === id)
  const click = (lista, el) => (editable ? () => onClickElemento?.(lista, el) : undefined)
  // Barrido de la herramienta Borrar: mientras se mantiene apretado el
  // botón/dedo, cada elemento que el puntero cruza se borra — este handler
  // solo actúa (ver onHoverElementoBorrar en PizarraTactica.jsx) si la
  // herramienta activa es "borrar" Y el puntero está actualmente
  // presionado; en cualquier otro caso no hace nada, así que es seguro
  // cablearlo siempre sin pisar el comportamiento de otras herramientas.
  const hoverBorrar = (lista, el) => (editable ? () => onHoverBorrar?.(lista, el) : undefined)
  const puedeArrastrar = (el) => editable && !el.bloqueado && (herramienta === 'mover' || (herramienta === 'seleccionar' && estaSeleccionado))
  // Opacidad final de un elemento: si viene con `opacity` explícito (fade
  // in/out calculado por el motor de interpolación de escenas) se respeta
  // tal cual; si no, el criterio de siempre (atenuado si está bloqueado).
  const op = (el) => (el.opacity !== undefined ? el.opacity : el.bloqueado ? 0.55 : 1)

  // Rotar equipamiento (arcos, etc.) y redimensionar formas: un único
  // mecanismo (Transformer de Konva) para ambos, cada uno acotado a lo que
  // pide la spec — el de figuras solo rota (sin anclas de resize), el de
  // zonas solo redimensiona (sin rotar). Se engancha al nodo Konva de la
  // única figura/zona seleccionada; con 0 o 2+ seleccionados, se oculta.
  const figuraNodosRef = useRef({})
  const zonaNodosRef = useRef({})
  const imagenNodosRef = useRef({})
  const jugadorNodosRef = useRef({})
  const transformerFiguraRef = useRef(null)
  const transformerZonaRef = useRef(null)
  const transformerImagenRef = useRef(null)
  const transformerJugadorRef = useRef(null)

  const figuraSeleccionada =
    editable && herramienta === 'seleccionar' && seleccionados.length === 1 && seleccionados[0].lista === 'figuras'
      ? escena.figuras.find((f) => f.id === seleccionados[0].id)
      : null
  const figuraSeleccionadaId = figuraSeleccionada && !figuraSeleccionada.bloqueado ? figuraSeleccionada.id : null
  const zonaSeleccionada =
    editable && herramienta === 'seleccionar' && seleccionados.length === 1 && seleccionados[0].lista === 'zonas'
      ? escena.zonas.find((z) => z.id === seleccionados[0].id)
      : null
  const zonaRedimensionableId = zonaSeleccionada && !zonaSeleccionada.bloqueado && ZONA_REDIMENSIONABLE.has(zonaSeleccionada.tipo) ? zonaSeleccionada.id : null
  const imagenSeleccionada =
    editable && herramienta === 'seleccionar' && seleccionados.length === 1 && seleccionados[0].lista === 'imagenes'
      ? (escena.imagenes || []).find((im) => im.id === seleccionados[0].id)
      : null
  const imagenSeleccionadaId = imagenSeleccionada && !imagenSeleccionada.bloqueado ? imagenSeleccionada.id : null
  // Orientación del jugador: igual mecanismo que las figuras, pero solo
  // rota (sin anclas de resize) — el tamaño de la ficha no es algo que se
  // ajuste, solo hacia dónde "mira".
  const jugadorSeleccionado =
    editable && herramienta === 'seleccionar' && seleccionados.length === 1 && seleccionados[0].lista === 'jugadores'
      ? escena.jugadores.find((j) => j.id === seleccionados[0].id)
      : null
  const jugadorSeleccionadoId = jugadorSeleccionado && !jugadorSeleccionado.bloqueado ? jugadorSeleccionado.id : null

  useEffect(() => {
    const tr = transformerFiguraRef.current
    if (!tr) return
    const nodo = figuraSeleccionadaId ? figuraNodosRef.current[figuraSeleccionadaId] : null
    tr.nodes(nodo ? [nodo] : [])
    tr.getLayer()?.batchDraw()
  }, [figuraSeleccionadaId, escena.figuras])

  useEffect(() => {
    const tr = transformerZonaRef.current
    if (!tr) return
    const nodo = zonaRedimensionableId ? zonaNodosRef.current[zonaRedimensionableId] : null
    tr.nodes(nodo ? [nodo] : [])
    tr.getLayer()?.batchDraw()
  }, [zonaRedimensionableId, escena.zonas])

  useEffect(() => {
    const tr = transformerImagenRef.current
    if (!tr) return
    const nodo = imagenSeleccionadaId ? imagenNodosRef.current[imagenSeleccionadaId] : null
    tr.nodes(nodo ? [nodo] : [])
    tr.getLayer()?.batchDraw()
  }, [imagenSeleccionadaId, escena.imagenes])

  useEffect(() => {
    const tr = transformerJugadorRef.current
    if (!tr) return
    const nodo = jugadorSeleccionadoId ? jugadorNodosRef.current[jugadorSeleccionadoId] : null
    tr.nodes(nodo ? [nodo] : [])
    tr.getLayer()?.batchDraw()
  }, [jugadorSeleccionadoId, escena.jugadores])

  const finalizarTransformJugador = (j) => (e) => {
    const nodo = e.target
    nodo.scaleX(1)
    nodo.scaleY(1)
    onRotarJugador?.(j.id, nodo.rotation())
  }

  const finalizarRedimensionImagen = (im) => (e) => {
    const nodo = e.target
    const escalaX = nodo.scaleX()
    const escalaY = nodo.scaleY()
    nodo.scaleX(1)
    nodo.scaleY(1)
    onRedimensionarImagen?.(im.id, {
      x: nodo.x(),
      y: nodo.y(),
      width: Math.max(20, im.width * escalaX),
      height: Math.max(20, im.height * escalaY),
    })
  }

  // Rotar y redimensionar comparten un solo Transformer con anclas de
  // esquina (ver <Transformer ref={transformerFiguraRef}>) — Konva dispara
  // un único evento "transformend" con rotación y escala juntas, así que
  // se leen y aplican los dos acá. El modelo de datos solo tiene un
  // `escala` uniforme (no ancho/alto separados), así que se toma scaleX
  // como el factor (las anclas de esquina mantienen X/Y iguales).
  const finalizarTransformFigura = (f) => (e) => {
    const nodo = e.target
    const factor = nodo.scaleX()
    nodo.scaleX(1)
    nodo.scaleY(1)
    onRotarFigura?.(f.id, nodo.rotation())
    if (factor !== 1) {
      const nuevaEscala = Math.max(0.3, Math.min(3, (f.escala || 1) * factor))
      onRedimensionarFigura?.(f.id, nuevaEscala)
    }
  }

  // Rect/Rombo/Hexágono: el nodo Konva tiene x/y = esquina superior
  // izquierda de la zona (igual que el modelo), así que el valor final del
  // transform se lee directo.
  const finalizarRedimensionZona = (z) => (e) => {
    const nodo = e.target
    const escalaX = nodo.scaleX()
    const escalaY = nodo.scaleY()
    nodo.scaleX(1)
    nodo.scaleY(1)
    onRedimensionarZona?.(z.id, {
      x: nodo.x(),
      y: nodo.y(),
      width: Math.max(10, z.width * escalaX),
      height: Math.max(10, z.height * escalaY),
    })
  }

  // Círculo/Óvalo: el nodo Konva (Ellipse) usa x/y = CENTRO, no esquina —
  // hay que convertir de vuelta a esquina superior izquierda para el modelo.
  const finalizarRedimensionOvalo = (z) => (e) => {
    const nodo = e.target
    const escalaX = nodo.scaleX()
    const escalaY = nodo.scaleY()
    nodo.scaleX(1)
    nodo.scaleY(1)
    const width = Math.max(10, z.width * escalaX)
    const height = Math.max(10, z.height * escalaY)
    onRedimensionarZona?.(z.id, { x: nodo.x() - width / 2, y: nodo.y() - height / 2, width, height })
  }

  return (
    <Stage
      ref={stageRef}
      width={anchoEfectivo * escala}
      height={altoEfectivo * escala}
      scaleX={escala}
      scaleY={escala}
      onMouseDown={onStageMouseDown}
      onMouseMove={onStageMouseMove}
      onMouseUp={onStageMouseUp}
      onTouchStart={onStageMouseDown}
      onTouchMove={onStageMouseMove}
      onTouchEnd={onStageMouseUp}
      onDblClick={onStageDblClick}
      onDblTap={onStageDblClick}
    >
      <Layer>
        <Rect
          name="fondo"
          x={0}
          y={0}
          width={anchoEfectivo}
          height={altoEfectivo}
          {...(patronCesped
            ? { fillPatternImage: patronCesped, fillPatternRepeat: 'repeat' }
            : { fill: coloresCampo.fondo })}
        />
        {campo.lineas && (
          <Group listening={false}>
            {horizontal
              ? <LineasCampoHorizontal ancho={anchoEfectivo} alto={altoEfectivo} color={coloresCampo.linea} />
              : <LineasCampo tipo={campo.tipo} alto={alto} color={coloresCampo.linea} />}
          </Group>
        )}
        {/* La grilla táctica (Select Grid) asume la cancha parada — se
            oculta en orientación horizontal en vez de mostrarla mal
            calculada (fuera de alcance rotarla también por ahora). */}
        {!horizontal && campo.grid && campo.grid !== 'ninguno' && (
          <Group listening={false} opacity={0.5}>
            <GrillaOverlay grid={campo.grid} tipo={campo.tipo} alto={alto} />
          </Group>
        )}

        {/* "Subir imagen" (spec 5.1): siempre debajo de jugadores/flechas/
            zonas, para poder dibujar encima como referencia. */}
        {(escena.imagenes || []).map((im) => (
          <ImagenElemento
            key={im.id}
            elemento={im}
            registrarNodo={(id, nodo) => { imagenNodosRef.current[id] = nodo }}
            stroke={estaSeleccionado('imagenes', im.id) ? '#7a1230' : undefined}
            strokeWidth={estaSeleccionado('imagenes', im.id) ? 3 : 0}
            opacity={op(im)}
            draggable={puedeArrastrar(im)}
            onDragEnd={(e) => onMoverElemento?.('imagenes', im.id, e.target.x(), e.target.y())}
            onClick={click('imagenes', im)}
            onTransformEnd={finalizarRedimensionImagen(im)}
          />
        ))}

        {editable && imagenSeleccionadaId && (
          <Transformer
            ref={transformerImagenRef}
            rotateEnabled={false}
            flipEnabled={false}
            borderStroke="#7a1230"
            anchorStroke="#7a1230"
            anchorFill="#fff"
            anchorSize={8}
          />
        )}

        {escena.zonas.map((z) => {
          const patron = z.patronRelleno || (z.relleno ? 'liso' : 'ninguno')
          const redimensionable = ZONA_REDIMENSIONABLE.has(z.tipo)
          const comun = {
            stroke: z.color,
            strokeWidth: z.grosor || 3,
            dash: z.punteada ? [10, 6] : undefined,
            ...propsRelleno(patron, z.color, patronesListos),
            opacity: op(z),
            onClick: click('zonas', z),
            draggable: puedeArrastrar(z),
            onDragEnd: (e) => onMoverElemento?.('zonas', z.id, e.target.x(), e.target.y()),
            ref: redimensionable ? (nodo) => { if (nodo) zonaNodosRef.current[z.id] = nodo } : undefined,
            onTransformEnd: redimensionable ? finalizarRedimensionZona(z) : undefined,
          }
          if (estaSeleccionado('zonas', z.id)) comun.stroke = '#7a1230'
          if (z.tipo === 'ovalo') {
            return (
              <Ellipse
                key={z.id}
                x={z.x + z.width / 2}
                y={z.y + z.height / 2}
                radiusX={z.width / 2}
                radiusY={z.height / 2}
                {...comun}
                onTransformEnd={redimensionable ? finalizarRedimensionOvalo(z) : undefined}
              />
            )
          }
          if (z.tipo === 'rombo') {
            return <Line key={z.id} x={z.x} y={z.y} points={puntosRombo(0, 0, z.width, z.height)} closed {...comun} />
          }
          if (z.tipo === 'hexagono') {
            const rx = z.width / 2
            const ry = z.height / 2
            const pts = Array.from({ length: 6 }, (_, i) => {
              const ang = (Math.PI / 3) * i - Math.PI / 2
              return [rx + rx * Math.cos(ang), ry + ry * Math.sin(ang)]
            }).flat()
            return <Line key={z.id} x={z.x} y={z.y} points={pts} closed {...comun} />
          }
          if (z.tipo === 'poligono') {
            return <Line key={z.id} points={z.puntos} closed {...comun} />
          }
          return <Rect key={z.id} x={z.x} y={z.y} width={z.width} height={z.height} {...comun} />
        })}

        {editable && zonaRedimensionableId && (
          <Transformer
            ref={transformerZonaRef}
            rotateEnabled={false}
            flipEnabled={false}
            borderStroke="#7a1230"
            anchorStroke="#7a1230"
            anchorFill="#fff"
            anchorSize={8}
          />
        )}

        {dibujoEnCurso?.tipo === 'zona' && (
          <Rect
            x={Math.min(dibujoEnCurso.x1, dibujoEnCurso.x2)}
            y={Math.min(dibujoEnCurso.y1, dibujoEnCurso.y2)}
            width={Math.abs(dibujoEnCurso.x2 - dibujoEnCurso.x1)}
            height={Math.abs(dibujoEnCurso.y2 - dibujoEnCurso.y1)}
            stroke={dibujoEnCurso.color}
            strokeWidth={dibujoEnCurso.grosor}
            dash={dibujoEnCurso.punteada ? [10, 6] : undefined}
            opacity={0.7}
          />
        )}

        {dibujoEnCurso?.tipo === 'poligono' && (
          <>
            <Line
              points={dibujoEnCurso.cursor ? [...dibujoEnCurso.puntos, dibujoEnCurso.cursor.x, dibujoEnCurso.cursor.y] : dibujoEnCurso.puntos}
              stroke={dibujoEnCurso.color}
              strokeWidth={dibujoEnCurso.grosor}
              dash={[6, 4]}
              opacity={0.8}
            />
            {Array.from({ length: dibujoEnCurso.puntos.length / 2 }).map((_, i) => (
              <Circle key={i} x={dibujoEnCurso.puntos[i * 2]} y={dibujoEnCurso.puntos[i * 2 + 1]} radius={4} fill={dibujoEnCurso.color} />
            ))}
          </>
        )}

        {escena.figuras.map((f) => f.rastroPoints && (
          <Line key={`rastro-${f.id}`} points={f.rastroPoints} stroke={f.color} strokeWidth={2} opacity={0.35} lineCap="round" listening={false} />
        ))}

        {escena.figuras.map((f) => (
          <Group
            key={f.id}
            ref={(nodo) => { if (nodo) figuraNodosRef.current[f.id] = nodo }}
            x={f.x}
            y={f.y}
            rotation={f.rotacion || 0}
            scaleX={f.escala || 1}
            scaleY={f.escala || 1}
            opacity={op(f)}
            draggable={puedeArrastrar(f)}
            onDragEnd={(e) => onMoverElemento?.('figuras', f.id, e.target.x(), e.target.y())}
            onClick={click('figuras', f)}
            onMouseEnter={hoverBorrar('figuras', f)}
            onTransformEnd={finalizarTransformFigura(f)}
          >
            {estaSeleccionado('figuras', f.id) && <Circle radius={18} stroke="#7a1230" strokeWidth={2} dash={[4, 3]} />}
            <FiguraForma tipo={f.tipo} color={f.color} rotacion={f.rotacion} src={f.src} />
          </Group>
        ))}

        {editable && figuraSeleccionadaId && (
          <Transformer
            ref={transformerFiguraRef}
            rotateEnabled
            enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
            boundBoxFunc={(oldBox, newBox) => (newBox.width < 10 || newBox.width > 160 ? oldBox : newBox)}
            borderStroke="#7a1230"
            anchorStroke="#7a1230"
            anchorFill="#fff"
            rotateAnchorOffset={22}
          />
        )}

        {escena.trazos.map((t) => (
          <Line
            key={t.id}
            points={t.points}
            stroke={t.color}
            strokeWidth={t.grosor || 3}
            opacity={op(t)}
            lineCap="round"
            lineJoin="round"
            tension={0.4}
            onClick={click('trazos', t)}
            onMouseEnter={hoverBorrar('trazos', t)}
          />
        ))}
        {dibujoEnCurso?.tipo === 'trazo' && (
          <Line points={dibujoEnCurso.points} stroke={dibujoEnCurso.color} strokeWidth={dibujoEnCurso.grosor} lineCap="round" lineJoin="round" tension={0.4} opacity={0.7} />
        )}

        {escena.flechas.map((a) => {
          const tipo = a.tipoLinea || 'flecha'
          const puntos = handleCurva?.id === a.id ? [a.points[0], a.points[1], handleCurva.x, handleCurva.y, a.points[4], a.points[5]] : a.points
          const comun = {
            points: puntos,
            stroke: estaSeleccionado('flechas', a.id) ? '#7a1230' : a.color,
            strokeWidth: a.grosor || 3,
            tension: a.tension || 0,
            dash: dashDeFlecha(a),
            opacity: op(a),
            onClick: click('flechas', a),
            onMouseEnter: hoverBorrar('flechas', a),
          }
          // Punto relleno en el inicio: marca las flechas "de movimiento"
          // (nacen pegadas a un jugador o a la pelota) — esas son las que
          // van a animar solas con una escena única (ver interpolarEscenas.js).
          const puntoOrigen = (a.origenJugadorId || a.origenFiguraId) && (
            <Circle x={puntos[0]} y={puntos[1]} radius={(a.grosor || 3) + 2} fill={comun.stroke} opacity={op(a)} listening={false} />
          )
          if (tipo === 'linea') {
            // Estructura "doble": dos rectas paralelas en vez de una, sin
            // punta — no aplica a flecha/bloqueo (la punta/barra duplicada
            // se ve mal), solo a la línea simple.
            if (a.estructura === 'doble') {
              const off = (a.grosor || 3) * 1.4 + 2.5
              return (
                <Group key={a.id} opacity={op(a)} onClick={click('flechas', a)} onMouseEnter={hoverBorrar('flechas', a)}>
                  <Line {...comun} opacity={1} points={desplazarPuntosPerpendicular(puntos, off)} lineCap="round" />
                  <Line {...comun} opacity={1} points={desplazarPuntosPerpendicular(puntos, -off)} lineCap="round" />
                  {puntoOrigen}
                </Group>
              )
            }
            return (
              <Group key={a.id}>
                <Line {...comun} lineCap="round" />
                {puntoOrigen}
              </Group>
            )
          }
          if (tipo === 'bloqueo') {
            return (
              <Group key={a.id} opacity={op(a)} onClick={click('flechas', a)} onMouseEnter={hoverBorrar('flechas', a)}>
                <Line points={puntos} stroke={comun.stroke} strokeWidth={a.grosor || 3} tension={a.tension || 0} dash={dashDeFlecha(a)} lineCap="round" />
                <Line points={puntosBarraBloqueo(puntos)} stroke={comun.stroke} strokeWidth={a.grosor || 3} lineCap="round" />
              </Group>
            )
          }
          return (
            <Group key={a.id}>
              <Arrow {...comun} fill={comun.stroke} pointerAtBeginning={tipo === 'flecha-doble'} pointerAtEnding pointerLength={10} pointerWidth={10} />
              {puntoOrigen}
            </Group>
          )
        })}
        {dibujoEnCurso?.tipo === 'flecha' && (
          <Arrow
            points={
              dibujoEnCurso.camino && dibujoEnCurso.camino.length >= 4
                ? dibujoEnCurso.camino
                : [dibujoEnCurso.x1, dibujoEnCurso.y1, dibujoEnCurso.x2, dibujoEnCurso.y2]
            }
            tension={dibujoEnCurso.camino ? 0.5 : 0}
            stroke={dibujoEnCurso.color}
            fill={dibujoEnCurso.color}
            strokeWidth={dibujoEnCurso.grosor}
            dash={dibujoEnCurso.tipoLinea === 'linea' ? undefined : dashDeFlecha({ estilo: dibujoEnCurso.estilo })}
            pointerAtBeginning={dibujoEnCurso.tipoLinea === 'flecha-doble'}
            pointerAtEnding={dibujoEnCurso.tipoLinea !== 'linea'}
            pointerLength={dibujoEnCurso.tipoLinea === 'linea' ? 0 : 10}
            pointerWidth={dibujoEnCurso.tipoLinea === 'linea' ? 0 : 10}
            opacity={0.7}
          />
        )}

        {editable &&
          seleccionados.length === 1 &&
          seleccionados[0].lista === 'flechas' &&
          (() => {
            const a = escena.flechas.find((f) => f.id === seleccionados[0].id)
            if (!a || !a.points || a.points.length !== 6 || a.bloqueado) return null
            const cx = handleCurva?.id === a.id ? handleCurva.x : a.points[2]
            const cy = handleCurva?.id === a.id ? handleCurva.y : a.points[3]
            return (
              <Circle
                x={cx}
                y={cy}
                radius={5}
                fill="#7a1230"
                stroke="#fff"
                strokeWidth={1}
                draggable
                onDragMove={(e) => onArrastrarHandleCurva?.(a.id, e.target.x(), e.target.y(), false)}
                onDragEnd={(e) => onArrastrarHandleCurva?.(a.id, e.target.x(), e.target.y(), true)}
              />
            )
          })()}

        {escena.jugadores.map((j) => j.rastroPoints && (
          <Line key={`rastro-${j.id}`} points={j.rastroPoints} stroke={j.color} strokeWidth={2} opacity={0.35} lineCap="round" listening={false} />
        ))}

        {/* Efecto "Conectores": línea viva entre las posiciones ACTUALES de
            dos elementos — no tiene geometría propia, se recalcula cada
            render desde escena.jugadores/figuras (ya interpolados). */}
        {(escena.conectores || []).map((c) => {
          const buscar = (lista, id) => (lista === 'jugadores' ? escena.jugadores : escena.figuras).find((el) => el.id === id)
          const a = buscar(c.listaA, c.idA)
          const b = buscar(c.listaB, c.idB)
          if (!a || !b) return null
          return (
            <Line
              key={c.id}
              points={[a.x, a.y, b.x, b.y]}
              stroke={estaSeleccionado('conectores', c.id) ? '#7a1230' : c.color}
              strokeWidth={2}
              dash={[6, 5]}
              opacity={op(c)}
              onClick={click('conectores', c)}
              onMouseEnter={hoverBorrar('conectores', c)}
            />
          )
        })}

        {escena.jugadores.map((j) => (
          <Group
            key={j.id}
            ref={(nodo) => { if (nodo) jugadorNodosRef.current[j.id] = nodo }}
            x={j.x}
            y={j.y}
            rotation={j.rotacion || 0}
            opacity={op(j)}
            draggable={puedeArrastrar(j)}
            onDragEnd={(e) => onMoverElemento?.('jugadores', j.id, e.target.x(), e.target.y())}
            onClick={click('jugadores', j)}
            onMouseEnter={hoverBorrar('jugadores', j)}
            onDblClick={() => onEditarNumero?.(j)}
            onDblTap={() => onEditarNumero?.(j)}
            onTransformEnd={finalizarTransformJugador(j)}
          >
            {estaSeleccionado('jugadores', j.id) && <Circle radius={17} stroke="#7a1230" strokeWidth={2} dash={[4, 3]} />}
            <TokenJugador
              color={j.color}
              forma={j.forma || 'camiseta'}
              numero={j.numero}
              mostrarNumero={j.mostrarNumero !== false}
            />
          </Group>
        ))}

        {editable && jugadorSeleccionadoId && (
          <Transformer
            ref={transformerJugadorRef}
            rotateEnabled
            enabledAnchors={[]}
            borderStroke="#7a1230"
            anchorStroke="#7a1230"
            anchorFill="#fff"
            rotateAnchorOffset={20}
          />
        )}

        {/* Efecto "Resalto": marcador puntual con anillo pulsante — se
            posiciona y se borra igual que un jugador/figura, pero no rota
            ni se redimensiona. */}
        {(escena.resaltos || []).map((r) => (
          <Group
            key={r.id}
            x={r.x}
            y={r.y}
            opacity={op(r)}
            draggable={puedeArrastrar(r)}
            onDragEnd={(e) => onMoverElemento?.('resaltos', r.id, e.target.x(), e.target.y())}
            onClick={click('resaltos', r)}
            onMouseEnter={hoverBorrar('resaltos', r)}
          >
            {estaSeleccionado('resaltos', r.id) && <Circle radius={RADIO_RESALTO + 6} stroke="#7a1230" strokeWidth={2} dash={[4, 3]} />}
            <AnilloResalto color={r.color} />
          </Group>
        ))}

        {escena.textos.map((t) => (
          <Group key={t.id}>
            {estaSeleccionado('textos', t.id) && (
              <Rect x={t.x - 4} y={t.y - 4} width={t.texto.length * 7 + 8} height={20} stroke="#7a1230" dash={[4, 3]} />
            )}
            {t.fondo && <Rect x={t.x - 4} y={t.y - 3} width={t.texto.length * 7 + 8} height={19} fill="#00000099" cornerRadius={3} />}
            <Text
              text={t.texto}
              x={t.x}
              y={t.y}
              fontSize={14}
              fontStyle="bold"
              fill={t.color}
              opacity={op(t)}
              draggable={puedeArrastrar(t)}
              onDragEnd={(e) => onMoverElemento?.('textos', t.id, e.target.x(), e.target.y())}
              onClick={click('textos', t)}
              onMouseEnter={hoverBorrar('textos', t)}
              onDblClick={() => onEditarTexto?.(t)}
              onDblTap={() => onEditarTexto?.(t)}
            />
          </Group>
        ))}
      </Layer>
    </Stage>
  )
}
