import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import CampoLienzo, { ANCHO, CAMPOS, COLORES_CAMPO } from './CampoLienzo'
import ManualControl from './ManualControl'
import EscenasTimeline from './EscenasTimeline'
import AnimacionPanel from './AnimacionPanel'
import { normalizarEscenaV2, nuevaEscenaVaciaV2 } from './normalizarEscenaV2'
import { generarPatronRayas, generarPatronCesped, puntosOndulados } from '../../utils/canchaGeometria'
import JugadasPanel from './JugadasPanel'
import './PizarraTactica.css'

let idSeq = 1
const nuevoId = () => `el-${Date.now()}-${idSeq++}`

const COLORES_JUGADOR = [
  '#7a1230', '#1d4ed8', '#111827', '#f97316', '#0ea5e9',
  '#16a34a', '#eab308', '#db2777', '#8b5cf6', '#64748b',
  '#ffffff', '#e11d48',
]
const PALETA_DIBUJO = ['#7a1230', '#111827', '#1d4ed8', '#e11d48', '#16a34a', '#eab308', '#ffffff']
const TAMANOS = [
  { valor: 2, etiqueta: 'Chico' },
  { valor: 4, etiqueta: 'Mediano' },
  { valor: 7, etiqueta: 'Grande' },
]
const ESCALAS_FIGURA = [
  { valor: 0.7, etiqueta: 'Chico' },
  { valor: 1, etiqueta: 'Mediano' },
  { valor: 1.4, etiqueta: 'Grande' },
]

const desplazarElemento = (el, dx, dy) =>
  el.points ? { ...el, points: el.points.map((v, i) => v + (i % 2 === 0 ? dx : dy)) } : { ...el, x: el.x + dx, y: el.y + dy }

/**
 * Pizarra táctica rediseñada: cancha (CampoLienzo) + Manual de Control
 * colapsable + timeline de escenas + generación de animación en video.
 * Reemplaza a CanchaEditor en EjercicioDetalle (Agenda diaria) y
 * EjercicioTacticoDetalle (Entrenamientos Desglosados) — PlanPartidoEditor y
 * la lista de EjerciciosTacticos (formulario de alta rápida) siguen usando
 * el CanchaEditor clásico sin cambios.
 *
 * `value`/`onChange` llevan el modelo v2 completo
 * ({version:2, campo, equipos, escenas}); el padre es responsable de
 * persistirlo tal cual en `dibujo_json`.
 *
 * `ejercicioId` + `endpointAnimacion` (por defecto "ejercicios-tacticos",
 * ver useVideoRecorder) determinan a qué recurso de la API se sube el video
 * de animación generado — pasar `endpointAnimacion="ejercicios"` desde
 * EjercicioDetalle.
 *
 * `onGuardar` (opcional): si se pasa, aparece un botón "Guardar" en la
 * barra de acciones de la pizarra (spec 5.1) — el componente no persiste
 * nada por sí mismo, delega en el callback del padre (misma función que ya
 * usa el botón "Guardar" de la página).
 *
 * Expone `exportarImagen` vía ref (forwardRef/useImperativeHandle) para que
 * un botón fuera del componente (ej. el encabezado de la ficha, spec 8.1)
 * pueda disparar la misma exportación que el ícono ⬇ interno.
 */
const PizarraTactica = forwardRef(function PizarraTactica(
  { value, onChange, editable = true, nombreArchivoExport, ejercicioId, endpointAnimacion, onGuardar },
  refExterna
) {
  const stageRef = useRef(null)
  const internalChangeRef = useRef(false)
  const cancelandoTextoRef = useRef(false)
  const stageWrapRef = useRef(null)
  // true mientras el puntero/dedo está presionado con la herramienta
  // Borrar activa — permite "barrer" varios elementos en un solo gesto en
  // vez de un click prolijo por pieza (ver onHoverElementoBorrar).
  const borrandoRef = useRef(false)
  const [escala, setEscala] = useState(1)
  const modelo = normalizarEscenaV2(value)
  const alto = CAMPOS[modelo.campo.tipo]?.alto ?? CAMPOS.completa.alto
  // Cancha "acostada" (ver CampoLienzo.jsx): mismo criterio ahí y acá para
  // no desalinear la medición de escala con lo que realmente se dibuja.
  const horizontal = modelo.campo.tipo === 'completa' && modelo.campo.orientacion === 'horizontal'
  const anchoEfectivo = horizontal ? alto : ANCHO
  const altoEfectivo = horizontal ? ANCHO : alto

  // La cancha se dibuja siempre en su sistema de coordenadas interno fijo
  // (ANCHO x alto); acá se mide cuánto espacio real hay disponible en
  // `.pizarra-stage-wrap` (que ahora ocupa todo el alto/ancho sobrante de
  // la columna vía flex, independiente del tamaño del propio Stage — sin
  // esto la medición sería circular) y se la agranda o achica para que
  // ocupe TODO ese espacio sin recortarse ni desbordar — ya no hay tope en
  // 1, la pizarra ahora vive siempre a pantalla completa (ver
  // PizarraTacticaEmbebida) así que conviene que la cancha crezca todo lo
  // que el monitor permita en vez de quedarse en su tamaño nativo.
  useEffect(() => {
    const el = stageWrapRef.current
    if (!el) return
    const medir = () => {
      const anchoDisponible = el.clientWidth
      const altoDisponible = el.clientHeight
      if (anchoDisponible <= 0 || altoDisponible <= 0) return
      setEscala(Math.min(anchoDisponible / anchoEfectivo, altoDisponible / altoEfectivo))
    }
    medir()
    const observer = new ResizeObserver(medir)
    observer.observe(el)
    return () => observer.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modelo.campo.tipo, modelo.campo.orientacion])

  const [indiceEscena, setIndiceEscena] = useState(0)
  const escenaActivaIdx = Math.min(indiceEscena, modelo.escenas.length - 1)
  const escena = modelo.escenas[escenaActivaIdx]

  const [historial, setHistorial] = useState(() => [modelo])
  const [indiceHistorial, setIndiceHistorial] = useState(0)

  useEffect(() => {
    if (internalChangeRef.current) {
      internalChangeRef.current = false
      return
    }
    setHistorial([normalizarEscenaV2(value)])
    setIndiceHistorial(0)
    setSeleccionados([])
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  const [panelColapsado, setPanelColapsado] = useState(false)
  // "Mover/reposicionar panel" (spec 5.1): el Manual de Control se ancla a
  // la derecha por defecto (spec 4), pero se puede pasar a la izquierda —
  // útil en pantallas angostas o según preferencia de quien dibuja.
  const [panelLado, setPanelLado] = useState('derecha')
  const [panelAnimacionAbierto, setPanelAnimacionAbierto] = useState(false)
  const [panelJugadasAbierto, setPanelJugadasAbierto] = useState(false)
  const [herramienta, setHerramienta] = useState('seleccionar')
  const [seleccionados, setSeleccionados] = useState([])

  // Opciones activas de cada herramienta (equivalen a los popovers de
  // Línea/Formas + el color/número elegido en Generic Player/Equipamiento).
  const [colorDibujo, setColorDibujo] = useState(PALETA_DIBUJO[0])
  const [grosorDibujo, setGrosorDibujo] = useState(4)
  const [tipoLinea, setTipoLinea] = useState('flecha')
  const [curva, setCurva] = useState(false)
  const [estiloLinea, setEstiloLinea] = useState('solido')
  const [estructuraLinea, setEstructuraLinea] = useState('normal')
  const [formaZona, setFormaZona] = useState('rectangulo')
  const [punteadaZona, setPunteadaZona] = useState(false)
  const [patronRelleno, setPatronRelleno] = useState('ninguno')
  const [figuraEquipamiento, setFiguraEquipamiento] = useState('pelota')
  const [escalaFigura, setEscalaFigura] = useState(1)
  const [colorJugador, setColorJugador] = useState(COLORES_JUGADOR[0])
  const [formaJugador, setFormaJugador] = useState('camiseta')
  const [mostrarNumeroJugador, setMostrarNumeroJugador] = useState(true)
  // "Petos, modo rápido": con el modo activo, clickear un jugador ya
  // puesto en la cancha le asigna de una el color del equipo activo (A/B)
  // en vez de seleccionarlo — pensado para armar una formación completa
  // sin reabrir el popover por cada ficha (ver onClickElemento).
  const [modoPetos, setModoPetos] = useState(false)
  const [equipoPetosActivo, setEquipoPetosActivo] = useState('A')
  const [coloresPetos, setColoresPetos] = useState({ A: COLORES_JUGADOR[0], B: COLORES_JUGADOR[1] })
  const cambiarColorPeto = (equipo, color) => setColoresPetos((prev) => ({ ...prev, [equipo]: color }))
  // El recoloreo de petos actúa sobre un clic de "Seleccionar" (ver
  // onClickElemento) — si se activa el modo mientras está puesta la
  // herramienta "Jugador", tocar una ficha existente agregaría una encima
  // en vez de pintarla, así que se cambia de herramienta de una.
  const activarModoPetos = (activo) => {
    setModoPetos(activo)
    if (activo) setHerramienta('seleccionar')
  }
  // Efecto "Trayectoria": default para la próxima ficha/figura que se
  // coloque, y si hay una selección activa, se aplica también de una a lo
  // ya puesto en la cancha — mismo criterio dual que cambiarEscalaFigura.
  const [mostrarTrayectoriaJugador, setMostrarTrayectoriaJugador] = useState(false)
  const [mostrarTrayectoriaFigura, setMostrarTrayectoriaFigura] = useState(false)
  // Herramienta "Conector": guarda el primer elemento tocado hasta que se
  // toca el segundo (ver onClickElemento) — se resetea si se cambia de
  // herramienta antes de completar el par.
  const [conectorEnCurso, setConectorEnCurso] = useState(null)
  const [patronesListos, setPatronesListos] = useState({})

  const asegurarPatronRayas = (color) => {
    if (patronesListos[color]) return
    generarPatronRayas(color, (img) => setPatronesListos((prev) => (prev[color] ? prev : { ...prev, [color]: img })))
  }

  // Patrón de césped (fondo de cancha): se regenera cuando cambia el color
  // de cancha o el modo de patrón elegidos — 'ninguno' deja el fondo liso.
  const [patronCesped, setPatronCesped] = useState(null)
  useEffect(() => {
    const modo = modelo.campo.patronCesped || 'rayas'
    if (modo === 'ninguno') {
      setPatronCesped(null)
      return
    }
    const { fondo, fondoOscuro } = COLORES_CAMPO[modelo.campo.color] || COLORES_CAMPO.verde
    generarPatronCesped(fondo, fondoOscuro, modo, setPatronCesped)
  }, [modelo.campo.color, modelo.campo.patronCesped])

  const [dibujando, setDibujando] = useState(null)
  const [dibujandoZona, setDibujandoZona] = useState(null)
  const [trazoActual, setTrazoActual] = useState(null)
  const [poligonoEnCurso, setPoligonoEnCurso] = useState(null)
  const [seleccionRect, setSeleccionRect] = useState(null)
  const [handleCurva, setHandleCurva] = useState(null)
  const [editorTexto, setEditorTexto] = useState(null)
  const [editorNumero, setEditorNumero] = useState(null)

  // Aplica cambios a la escena activa (no al modelo completo) y guarda un
  // snapshot del modelo entero en el historial de deshacer/rehacer — igual
  // patrón que el CanchaEditor clásico, ahora sobre {campo,equipos,escenas}.
  const actualizarEscena = (cambios) => {
    const nuevaEscena = { ...escena, ...cambios }
    const nuevoModelo = {
      ...modelo,
      escenas: modelo.escenas.map((e, i) => (i === escenaActivaIdx ? nuevaEscena : e)),
    }
    aplicarModelo(nuevoModelo)
  }

  const aplicarModelo = (nuevoModelo) => {
    internalChangeRef.current = true
    setHistorial((prev) => [...prev.slice(0, indiceHistorial + 1), nuevoModelo])
    setIndiceHistorial((i) => i + 1)
    onChange(nuevoModelo)
  }

  const actualizarCampo = (cambios) => aplicarModelo({ ...modelo, campo: { ...modelo.campo, ...cambios } })

  const puedeDeshacer = indiceHistorial > 0
  const puedeRehacer = indiceHistorial < historial.length - 1
  const deshacer = () => {
    if (!puedeDeshacer) return
    internalChangeRef.current = true
    setIndiceHistorial((i) => i - 1)
    onChange(historial[indiceHistorial - 1])
  }
  const rehacer = () => {
    if (!puedeRehacer) return
    internalChangeRef.current = true
    setIndiceHistorial((i) => i + 1)
    onChange(historial[indiceHistorial + 1])
  }

  // Ctrl+Z / Ctrl+Shift+Z / Ctrl+Y — se ignoran si el foco está en un
  // input/textarea O en un editor de texto enriquecido (contenteditable),
  // para no robarle el undo al Tiptap de "Entrenamientos Desglosados".
  useEffect(() => {
    if (!editable) return
    const onKeyDown = (e) => {
      const el = document.activeElement
      if (el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA' || el?.isContentEditable) return
      if (!(e.ctrlKey || e.metaKey)) return
      if (e.key === 'z' && !e.shiftKey) {
        e.preventDefault()
        deshacer()
      } else if ((e.key === 'z' && e.shiftKey) || e.key === 'y') {
        e.preventDefault()
        rehacer()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, indiceHistorial, historial])

  // Si se cambia de herramienta antes de completar el segundo clic del
  // Conector, se descarta el primero (no queda "flotando" para la próxima
  // vez que se vuelva a elegir la herramienta).
  useEffect(() => {
    if (herramienta !== 'conector' && conectorEnCurso) {
      setConectorEnCurso(null)
      setSeleccionados([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [herramienta])

  useEffect(() => {
    if (!editable || herramienta !== 'seleccionar' || seleccionados.length === 0) return
    const onKeyDown = (e) => {
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault()
        eliminarSeleccion()
        return
      }
      const paso = e.shiftKey ? 20 : 5
      let dx = 0
      let dy = 0
      if (e.key === 'ArrowUp') dy = -paso
      else if (e.key === 'ArrowDown') dy = paso
      else if (e.key === 'ArrowLeft') dx = -paso
      else if (e.key === 'ArrowRight') dx = paso
      else return
      e.preventDefault()
      moverSeleccionEnBloque(dx, dy)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, herramienta, seleccionados, escena])

  useEffect(() => {
    if (!editable || !poligonoEnCurso) return
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setPoligonoEnCurso(null)
      } else if (e.key === 'Enter') {
        e.preventDefault()
        cerrarPoligono()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable, poligonoEnCurso])

  const moverElemento = (lista, id, x, y) => actualizarEscena({ [lista]: escena[lista].map((el) => (el.id === id ? { ...el, x, y } : el)) })
  const rotarFigura = (id, rotacion) => actualizarEscena({ figuras: escena.figuras.map((f) => (f.id === id ? { ...f, rotacion } : f)) })
  // Orientación del jugador (hacia dónde "mira" la ficha) — mismo patrón
  // que rotarFigura, sobre la lista de jugadores.
  const rotarJugador = (id, rotacion) => actualizarEscena({ jugadores: escena.jugadores.map((j) => (j.id === id ? { ...j, rotacion } : j)) })

  const cambiarMostrarTrayectoriaJugador = (valor) => {
    setMostrarTrayectoriaJugador(valor)
    const relevantes = seleccionados.filter((s) => s.lista === 'jugadores')
    if (relevantes.length === 0) return
    actualizarEscena({
      jugadores: escena.jugadores.map((j) => (relevantes.some((r) => r.id === j.id) && !j.bloqueado ? { ...j, mostrarTrayectoria: valor } : j)),
    })
  }
  const cambiarMostrarTrayectoriaFigura = (valor) => {
    setMostrarTrayectoriaFigura(valor)
    const relevantes = seleccionados.filter((s) => s.lista === 'figuras')
    if (relevantes.length === 0) return
    actualizarEscena({
      figuras: escena.figuras.map((f) => (relevantes.some((r) => r.id === f.id) && !f.bloqueado ? { ...f, mostrarTrayectoria: valor } : f)),
    })
  }

  // "Driblar, 3 formas rápidas": atajo que arma una flecha ondulada (ya es
  // el estilo "drible" de la herramienta Línea) desde el único jugador
  // seleccionado en vez de dibujarla a mano — el ángulo sigue la
  // orientación actual de la ficha (rotacion: 0 = "mirando hacia arriba",
  // mismo criterio que Orientación del jugador), así que "Recto" sale
  // realmente hacia donde mira el jugador.
  const ANGULO_DRIBLE = { recto: 0, izquierda: -35, derecha: 35 }
  const DISTANCIA_DRIBLE = 90
  const driblar = (direccion) => {
    if (seleccionados.length !== 1 || seleccionados[0].lista !== 'jugadores') return
    const jugador = escena.jugadores.find((j) => j.id === seleccionados[0].id)
    if (!jugador || jugador.bloqueado) return
    const anguloRad = ((jugador.rotacion || 0) + (ANGULO_DRIBLE[direccion] || 0)) * (Math.PI / 180)
    const x2 = jugador.x + DISTANCIA_DRIBLE * Math.sin(anguloRad)
    const y2 = jugador.y - DISTANCIA_DRIBLE * Math.cos(anguloRad)
    actualizarEscena({
      flechas: [
        ...escena.flechas,
        {
          id: nuevoId(),
          points: puntosOndulados(jugador.x, jugador.y, x2, y2),
          color: jugador.color,
          estilo: 'solido',
          estructura: 'normal',
          tension: 0.4,
          tipoLinea: 'ondulada',
          grosor: grosorDibujo,
          origenJugadorId: jugador.id,
          origenFiguraId: null,
        },
      ],
    })
  }
  const jugadorSeleccionadoUnico =
    seleccionados.length === 1 &&
    seleccionados[0].lista === 'jugadores' &&
    !escena.jugadores.find((j) => j.id === seleccionados[0].id)?.bloqueado
  const redimensionarFigura = (id, escala) => actualizarEscena({ figuras: escena.figuras.map((f) => (f.id === id ? { ...f, escala } : f)) })
  const redimensionarZona = (id, cambios) => actualizarEscena({ zonas: escena.zonas.map((z) => (z.id === id ? { ...z, ...cambios } : z)) })
  const redimensionarImagen = (id, cambios) => actualizarEscena({ imagenes: (escena.imagenes || []).map((im) => (im.id === id ? { ...im, ...cambios } : im)) })
  const borrarElemento = (lista, id) => actualizarEscena({ [lista]: escena[lista].filter((el) => el.id !== id) })
  const toggleSeleccion = (lista, id) =>
    setSeleccionados((prev) =>
      prev.some((s) => s.lista === lista && s.id === id) ? prev.filter((s) => !(s.lista === lista && s.id === id)) : [...prev, { lista, id }]
    )

  const eliminarSeleccion = () => {
    if (seleccionados.length === 0) return
    const idsPorLista = {}
    seleccionados.forEach(({ lista, id }) => {
      idsPorLista[lista] = idsPorLista[lista] || new Set()
      idsPorLista[lista].add(id)
    })
    const cambios = {}
    Object.keys(idsPorLista).forEach((lista) => {
      cambios[lista] = escena[lista].filter((el) => !idsPorLista[lista].has(el.id))
    })
    actualizarEscena(cambios)
    setSeleccionados([])
  }

  const duplicarSeleccion = () => {
    if (seleccionados.length === 0) return
    const cambios = {}
    seleccionados.forEach(({ lista, id }) => {
      const base = (cambios[lista] || escena[lista]).find((el) => el.id === id)
      if (!base) return
      const copia = { ...desplazarElemento(base, 20, 20), id: nuevoId() }
      cambios[lista] = [...(cambios[lista] || escena[lista]), copia]
    })
    actualizarEscena(cambios)
    setSeleccionados([])
  }

  const bloquearSeleccion = () => {
    if (seleccionados.length === 0) return
    const cambios = {}
    seleccionados.forEach(({ lista, id }) => {
      const base = cambios[lista] || escena[lista]
      cambios[lista] = base.map((el) => (el.id === id ? { ...el, bloqueado: !el.bloqueado } : el))
    })
    actualizarEscena(cambios)
  }

  const moverSeleccionEnBloque = (dx, dy) => {
    const cambios = {}
    seleccionados.forEach(({ lista, id }) => {
      const base = cambios[lista] || escena[lista]
      cambios[lista] = base.map((el) => (el.id === id && !el.bloqueado ? desplazarElemento(el, dx, dy) : el))
    })
    actualizarEscena(cambios)
  }

  // Alinear/distribuir (5.1): solo tiene sentido para elementos con un
  // único punto de anclaje x/y (jugadores, figuras, textos, imágenes) — las
  // flechas (puntos múltiples) y zonas rect/ovalo/rombo/hexágono con ancho/
  // alto quedan afuera, igual que el "forma libre" con puntos sueltos.
  const LISTAS_ALINEABLES = new Set(['jugadores', 'figuras', 'textos', 'imagenes'])

  const alinearSeleccion = (eje) => {
    const relevantes = seleccionados.filter((s) => LISTAS_ALINEABLES.has(s.lista))
    const valores = relevantes.map(({ lista, id }) => escena[lista].find((el) => el.id === id)?.[eje]).filter((v) => v !== undefined)
    if (valores.length < 2) return
    const promedio = valores.reduce((a, b) => a + b, 0) / valores.length
    const cambios = {}
    relevantes.forEach(({ lista, id }) => {
      const base = cambios[lista] || escena[lista]
      cambios[lista] = base.map((el) => (el.id === id && !el.bloqueado ? { ...el, [eje]: promedio } : el))
    })
    actualizarEscena(cambios)
  }

  const distribuirSeleccion = (eje) => {
    const relevantes = seleccionados
      .filter((s) => LISTAS_ALINEABLES.has(s.lista))
      .map(({ lista, id }) => ({ lista, id, el: escena[lista].find((e) => e.id === id) }))
      .filter((x) => x.el)
      .sort((a, b) => a.el[eje] - b.el[eje])
    if (relevantes.length < 3) return
    const min = relevantes[0].el[eje]
    const max = relevantes[relevantes.length - 1].el[eje]
    const paso = (max - min) / (relevantes.length - 1)
    const cambios = {}
    relevantes.forEach(({ lista, id, el }, i) => {
      if (el.bloqueado) return
      const base = cambios[lista] || escena[lista]
      cambios[lista] = base.map((x) => (x.id === id ? { ...x, [eje]: min + paso * i } : x))
    })
    actualizarEscena(cambios)
  }

  // Tamaño de equipamiento (5.4): si hay figuras seleccionadas, cambiarlo
  // redimensiona esas de una — si no, solo queda como el tamaño por
  // defecto de la próxima figura que se coloque (mismo criterio que color/
  // tipo de equipamiento elegidos en el popover).
  const cambiarEscalaFigura = (valor) => {
    setEscalaFigura(valor)
    const relevantes = seleccionados.filter((s) => s.lista === 'figuras')
    if (relevantes.length === 0) return
    actualizarEscena({
      figuras: escena.figuras.map((f) =>
        relevantes.some((r) => r.id === f.id) && !f.bloqueado ? { ...f, escala: valor } : f
      ),
    })
  }

  const onClickElemento = (lista, elemento) => {
    if (herramienta === 'borrar') {
      if (elemento.bloqueado) return
      borrarElemento(lista, elemento.id)
    } else if (herramienta === 'candado') {
      actualizarEscena({ [lista]: escena[lista].map((el) => (el.id === elemento.id ? { ...el, bloqueado: !el.bloqueado } : el)) })
    } else if (herramienta === 'conector') {
      // Efecto "Conectores": primer clic sobre un jugador/figura elige el
      // origen (se marca como "seleccionado" nada más para dar feedback
      // visual), el segundo clic sobre OTRO elemento arma el conector.
      if ((lista !== 'jugadores' && lista !== 'figuras') || elemento.bloqueado) return
      if (!conectorEnCurso) {
        setConectorEnCurso({ lista, id: elemento.id })
        setSeleccionados([{ lista, id: elemento.id }])
      } else if (conectorEnCurso.lista === lista && conectorEnCurso.id === elemento.id) {
        setConectorEnCurso(null)
        setSeleccionados([])
      } else {
        actualizarEscena({
          conectores: [
            ...(escena.conectores || []),
            { id: nuevoId(), listaA: conectorEnCurso.lista, idA: conectorEnCurso.id, listaB: lista, idB: elemento.id, color: colorDibujo },
          ],
        })
        setConectorEnCurso(null)
        setSeleccionados([])
      }
    } else if (herramienta === 'seleccionar') {
      if (modoPetos && lista === 'jugadores' && !elemento.bloqueado) {
        actualizarEscena({ jugadores: escena.jugadores.map((j) => (j.id === elemento.id ? { ...j, color: coloresPetos[equipoPetosActivo] } : j)) })
        return
      }
      toggleSeleccion(lista, elemento.id)
    }
  }

  // Barrido de borrado: se dispara al pasar el puntero sobre un elemento
  // mientras está presionado (ver borrandoRef) y la herramienta Borrar
  // está activa — en cualquier otro caso no hace nada, así que es inocuo
  // tenerlo cableado siempre en CampoLienzo.
  const onHoverElementoBorrar = (lista, elemento) => {
    if (herramienta !== 'borrar' || !borrandoRef.current || elemento.bloqueado) return
    borrarElemento(lista, elemento.id)
  }

  const cerrarPoligono = () => {
    if (!poligonoEnCurso || poligonoEnCurso.puntos.length < 6) return
    actualizarEscena({
      zonas: [...escena.zonas, { id: nuevoId(), tipo: 'poligono', puntos: poligonoEnCurso.puntos, color: colorDibujo, grosor: grosorDibujo, punteada: punteadaZona, patronRelleno }],
    })
    setPoligonoEnCurso(null)
  }

  const posicionRelativa = (stage) => stage.getPointerPosition()

  const onStageMouseDown = (e) => {
    if (!editable) return
    const stage = e.target.getStage()
    const pos = posicionRelativa(stage)
    if (!pos) return
    const enVacio = e.target === stage || e.target.name?.() === 'fondo'

    if (herramienta === 'borrar') {
      borrandoRef.current = true
    }

    if (herramienta === 'jugador') {
      // Si el modo petos sigue activo (ej. se cambió de herramienta sin
      // desactivarlo) y el clic cae sobre una ficha ya puesta, se pinta en
      // vez de agregar una nueva encima — mismo radio de detección que ya
      // usa la herramienta Línea para "nace de un jugador".
      if (modoPetos) {
        const jugadorTocado = escena.jugadores.find((j) => Math.hypot(j.x - pos.x, j.y - pos.y) < 16)
        if (jugadorTocado && !jugadorTocado.bloqueado) {
          actualizarEscena({ jugadores: escena.jugadores.map((j) => (j.id === jugadorTocado.id ? { ...j, color: coloresPetos[equipoPetosActivo] } : j)) })
          return
        }
      }
      const usados = escena.jugadores.map((j) => j.numero || 0)
      const numero = usados.length ? Math.max(...usados) + 1 : 1
      actualizarEscena({
        jugadores: [
          ...escena.jugadores,
          {
            id: nuevoId(),
            color: colorJugador,
            forma: formaJugador,
            numero,
            mostrarNumero: mostrarNumeroJugador,
            mostrarTrayectoria: mostrarTrayectoriaJugador,
            x: pos.x,
            y: pos.y,
          },
        ],
      })
      return
    }
    if (herramienta === 'figura') {
      // Después de colocar el equipamiento pasa a "Seleccionar" con la
      // figura recién puesta ya elegida — así se puede arrastrar para
      // ajustar la posición al toque, sin tener que cambiar de herramienta
      // a mano primero (spec: "poder moverlo apenas se agrega").
      const id = nuevoId()
      actualizarEscena({ figuras: [...escena.figuras, { id, tipo: figuraEquipamiento, color: colorDibujo, x: pos.x, y: pos.y, rotacion: 0, escala: escalaFigura, mostrarTrayectoria: mostrarTrayectoriaFigura }] })
      setHerramienta('seleccionar')
      setSeleccionados([{ lista: 'figuras', id }])
      return
    }
    if (herramienta === 'resalto') {
      const id = nuevoId()
      actualizarEscena({ resaltos: [...(escena.resaltos || []), { id, x: pos.x, y: pos.y, color: colorDibujo }] })
      setHerramienta('seleccionar')
      setSeleccionados([{ lista: 'resaltos', id }])
      return
    }
    if (herramienta === 'conector' && enVacio) {
      setConectorEnCurso(null)
      setSeleccionados([])
      return
    }
    if (herramienta === 'texto') {
      cancelandoTextoRef.current = false
      setEditorTexto({ id: null, x: pos.x, y: pos.y, valor: '' })
      return
    }
    if (herramienta === 'linea') {
      const jugadorOrigen = escena.jugadores.find((j) => Math.hypot(j.x - pos.x, j.y - pos.y) < 16)
      const figuraOrigen = !jugadorOrigen && escena.figuras.find((f) => f.tipo === 'pelota' && Math.hypot(f.x - pos.x, f.y - pos.y) < 16)
      // Para "curva" se va acumulando el camino real del arrastre (mismo
      // mecanismo que el lápiz con trazoActual) — la curva final sigue
      // exactamente el gesto en vez de una ondulación fija calculada entre
      // los dos extremos.
      const camino = curva && tipoLinea !== 'ondulada' ? [pos.x, pos.y] : null
      setDibujando({ x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y, camino, origenJugadorId: jugadorOrigen?.id || null, origenFiguraId: figuraOrigen?.id || null })
      return
    }
    if (herramienta === 'zona') {
      if (formaZona === 'poligono') {
        if (!poligonoEnCurso) setPoligonoEnCurso({ puntos: [pos.x, pos.y], cursor: null })
        else if (poligonoEnCurso.puntos.length >= 6 && Math.hypot(pos.x - poligonoEnCurso.puntos[0], pos.y - poligonoEnCurso.puntos[1]) < 10) cerrarPoligono()
        else setPoligonoEnCurso({ ...poligonoEnCurso, puntos: [...poligonoEnCurso.puntos, pos.x, pos.y] })
        return
      }
      setDibujandoZona({ x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y })
      return
    }
    if (herramienta === 'lapiz') {
      setTrazoActual([pos.x, pos.y])
      return
    }
    if (herramienta === 'seleccionar' && enVacio) {
      if (!e.evt.shiftKey) setSeleccionados([])
      setSeleccionRect({ x1: pos.x, y1: pos.y, x2: pos.x, y2: pos.y })
    }
  }

  const onStageMouseMove = (e) => {
    const stage = e.target.getStage()
    const pos = posicionRelativa(stage)
    if (!pos) return
    if (dibujando) {
      setDibujando({
        ...dibujando,
        x2: pos.x,
        y2: pos.y,
        camino: dibujando.camino ? [...dibujando.camino, pos.x, pos.y] : dibujando.camino,
      })
    }
    if (dibujandoZona) {
      let x2 = pos.x
      let y2 = pos.y
      if (e.evt.shiftKey) {
        const { x1, y1 } = dibujandoZona
        const lado = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))
        x2 = x1 + Math.sign(x2 - x1 || 1) * lado
        y2 = y1 + Math.sign(y2 - y1 || 1) * lado
      }
      setDibujandoZona({ ...dibujandoZona, x2, y2 })
    }
    if (trazoActual) setTrazoActual((prev) => [...prev, pos.x, pos.y])
    if (seleccionRect) setSeleccionRect({ ...seleccionRect, x2: pos.x, y2: pos.y })
    if (poligonoEnCurso) setPoligonoEnCurso((prev) => ({ ...prev, cursor: { x: pos.x, y: pos.y } }))
  }

  const onStageMouseUp = () => {
    borrandoRef.current = false
    if (dibujando) {
      const { x1, y1, x2, y2 } = dibujando
      if (Math.hypot(x2 - x1, y2 - y1) > 8) {
        let points = [x1, y1, x2, y2]
        if (tipoLinea === 'ondulada') points = puntosOndulados(x1, y1, x2, y2)
        else if (curva && dibujando.camino && dibujando.camino.length >= 4) points = dibujando.camino
        actualizarEscena({
          flechas: [
            ...escena.flechas,
            {
              id: nuevoId(), points, color: colorDibujo, estilo: estiloLinea,
              estructura: estructuraLinea,
              tension: tipoLinea === 'ondulada' ? 0.4 : curva ? 0.5 : 0,
              tipoLinea, grosor: grosorDibujo,
              origenJugadorId: dibujando.origenJugadorId || null,
              origenFiguraId: dibujando.origenFiguraId || null,
            },
          ],
        })
      }
      setDibujando(null)
    }
    if (dibujandoZona) {
      const { x1, y1, x2, y2 } = dibujandoZona
      const ancho = Math.abs(x2 - x1)
      const altoZona = Math.abs(y2 - y1)
      if (ancho > 8 && altoZona > 8) {
        actualizarEscena({
          zonas: [...escena.zonas, { id: nuevoId(), tipo: formaZona, x: Math.min(x1, x2), y: Math.min(y1, y2), width: ancho, height: altoZona, color: colorDibujo, grosor: grosorDibujo, punteada: punteadaZona, patronRelleno }],
        })
      }
      setDibujandoZona(null)
    }
    if (trazoActual) {
      if (trazoActual.length >= 4) actualizarEscena({ trazos: [...escena.trazos, { id: nuevoId(), points: trazoActual, color: colorDibujo, grosor: grosorDibujo }] })
      setTrazoActual(null)
    }
    if (seleccionRect) {
      const xMin = Math.min(seleccionRect.x1, seleccionRect.x2)
      const xMax = Math.max(seleccionRect.x1, seleccionRect.x2)
      const yMin = Math.min(seleccionRect.y1, seleccionRect.y2)
      const yMax = Math.max(seleccionRect.y1, seleccionRect.y2)
      const dentro = (x, y) => x >= xMin && x <= xMax && y >= yMin && y <= yMax
      const nuevos = []
      escena.jugadores.forEach((j) => dentro(j.x, j.y) && nuevos.push({ lista: 'jugadores', id: j.id }))
      escena.figuras.forEach((f) => dentro(f.x, f.y) && nuevos.push({ lista: 'figuras', id: f.id }))
      escena.textos.forEach((t) => dentro(t.x, t.y) && nuevos.push({ lista: 'textos', id: t.id }))
      setSeleccionados((prev) => [...prev, ...nuevos.filter((n) => !prev.some((p) => p.lista === n.lista && p.id === n.id))])
      setSeleccionRect(null)
    }
  }

  const onArrastrarHandleCurva = (id, x, y, finalizar) => {
    if (!finalizar) {
      setHandleCurva({ id, x, y })
      return
    }
    actualizarEscena({ flechas: escena.flechas.map((f) => (f.id === id ? { ...f, points: [f.points[0], f.points[1], x, y, f.points[4], f.points[5]] } : f)) })
    setHandleCurva(null)
  }

  const confirmarEditorTexto = () => {
    if (cancelandoTextoRef.current) {
      cancelandoTextoRef.current = false
      return
    }
    if (!editorTexto) return
    const valor = editorTexto.valor.trim()
    if (!valor) {
      if (editorTexto.id) borrarElemento('textos', editorTexto.id)
      setEditorTexto(null)
      return
    }
    if (editorTexto.id) {
      actualizarEscena({ textos: escena.textos.map((t) => (t.id === editorTexto.id ? { ...t, texto: valor } : t)) })
    } else {
      actualizarEscena({ textos: [...escena.textos, { id: nuevoId(), x: editorTexto.x, y: editorTexto.y, texto: valor, color: colorDibujo, fondo: false }] })
    }
    setEditorTexto(null)
  }
  const cancelarEditorTexto = () => {
    cancelandoTextoRef.current = true
    setEditorTexto(null)
  }
  const onEditarTexto = (t) => {
    if (!editable || t.bloqueado) return
    cancelandoTextoRef.current = false
    setEditorTexto({ id: t.id, x: t.x, y: t.y, valor: t.texto })
  }

  // Número editable de una ficha (spec 5.3) — doble click sobre el token
  // abre un inputcito numérico encima, igual patrón que el editor de texto.
  const confirmarEditorNumero = () => {
    if (!editorNumero) return
    const numero = Number(editorNumero.valor)
    if (Number.isFinite(numero)) {
      actualizarEscena({ jugadores: escena.jugadores.map((j) => (j.id === editorNumero.id ? { ...j, numero } : j)) })
    }
    setEditorNumero(null)
  }
  const onEditarNumero = (j) => {
    if (!editable || j.bloqueado) return
    setEditorNumero({ id: j.id, x: j.x, y: j.y, valor: String(j.numero ?? '') })
  }

  // Carga una jugada guardada (JugadasPanel) reemplazando el tablero
  // completo — pasa por aplicarModelo para que quede en el historial de
  // deshacer, igual que cualquier otro cambio.
  const cargarJugada = (dibujoJson) => {
    aplicarModelo(normalizarEscenaV2(dibujoJson))
    setIndiceEscena(0)
    setSeleccionados([])
  }

  const vaciarCancha = () => {
    if (!window.confirm('¿Vaciar todo el dibujo de la escena actual?')) return
    actualizarEscena({ jugadores: [], flechas: [], figuras: [], textos: [], trazos: [], zonas: [], imagenes: [], conectores: [], resaltos: [] })
    setSeleccionados([])
  }

  const exportarImagen = () => {
    if (!stageRef.current) return
    const uri = stageRef.current.toDataURL({ pixelRatio: 2 })
    const link = document.createElement('a')
    link.download = nombreArchivoExport || 'pizarra-tactica.png'
    link.href = uri
    link.click()
  }

  // Miniatura liviana (PNG chico) para mostrar el tablero guardado sin
  // tener que montar Konva — usada por PizarraTacticaEmbebida al guardar.
  const obtenerMiniatura = () => {
    if (!stageRef.current) return null
    const anchoDestino = 320
    const pixelRatio = anchoDestino / stageRef.current.width()
    return stageRef.current.toDataURL({ pixelRatio })
  }

  useImperativeHandle(refExterna, () => ({ exportarImagen, obtenerMiniatura }))

  // "Subir imagen" (spec 5.1): se agrega como un elemento más de la escena
  // (centrada, tamaño inicial fijo), reutilizando el mismo mecanismo
  // genérico de mover/seleccionar/redimensionar/borrar que jugadores,
  // figuras y zonas. Se guarda como data URL directo en el dibujo_json — no
  // hay endpoint propio de subida, es una imagen de referencia liviana, no
  // un archivo del backend.
  const agregarImagenSubida = (e) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    const lector = new FileReader()
    lector.onload = () => {
      const anchoInicial = 140
      actualizarEscena({
        imagenes: [
          ...(escena.imagenes || []),
          {
            id: nuevoId(),
            src: lector.result,
            x: ANCHO / 2 - anchoInicial / 2,
            y: 40,
            width: anchoInicial,
            height: anchoInicial,
          },
        ],
      })
    }
    lector.readAsDataURL(archivo)
  }

  // "Elementos personalizados": a diferencia de "Subir imagen" (de
  // referencia, una sola, fondo) esto se agrega como una figura más
  // (reutiliza escala/rotación de equipamiento) para poder colocar varias
  // veces el mismo ícono propio. Se reescala en un canvas antes de
  // embeberla en el JSON de la escena, para no inflar el tamaño guardado
  // con una foto de cámara sin redimensionar.
  const agregarElementoPersonalizado = (e) => {
    const archivo = e.target.files?.[0]
    e.target.value = ''
    if (!archivo) return
    const lector = new FileReader()
    lector.onload = () => {
      const imagen = new window.Image()
      imagen.onload = () => {
        const maxLado = 160
        const factor = Math.min(1, maxLado / Math.max(imagen.width, imagen.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(imagen.width * factor))
        canvas.height = Math.max(1, Math.round(imagen.height * factor))
        canvas.getContext('2d').drawImage(imagen, 0, 0, canvas.width, canvas.height)
        const id = nuevoId()
        actualizarEscena({
          figuras: [
            ...escena.figuras,
            { id, tipo: 'personalizado', src: canvas.toDataURL('image/png'), x: ANCHO / 2, y: alto / 2, rotacion: 0, escala: escalaFigura },
          ],
        })
        setHerramienta('seleccionar')
        setSeleccionados([{ lista: 'figuras', id }])
      }
      imagen.src = lector.result
    }
    lector.readAsDataURL(archivo)
  }

  // --- Gestión de escenas (fotogramas clave de la animación) ---
  const crearEscenaDesdeActual = () => {
    const nueva = { ...nuevaEscenaVaciaV2(), nombre: `Escena ${modelo.escenas.length + 1}`, jugadores: escena.jugadores, figuras: escena.figuras, flechas: escena.flechas, textos: escena.textos, trazos: escena.trazos, zonas: escena.zonas, conectores: escena.conectores, resaltos: escena.resaltos }
    const escenas = [...modelo.escenas]
    escenas.splice(escenaActivaIdx + 1, 0, nueva)
    aplicarModelo({ ...modelo, escenas })
    setIndiceEscena(escenaActivaIdx + 1)
  }
  const duplicarEscena = (idx) => {
    const origen = modelo.escenas[idx]
    const copia = { ...origen, id: `escena-${Date.now()}-${idSeq++}`, nombre: `${origen.nombre} (copia)` }
    const escenas = [...modelo.escenas]
    escenas.splice(idx + 1, 0, copia)
    aplicarModelo({ ...modelo, escenas })
    setIndiceEscena(idx + 1)
  }
  const eliminarEscena = (idx) => {
    if (modelo.escenas.length <= 1) return
    if (!window.confirm('¿Eliminar esta escena?')) return
    const escenas = modelo.escenas.filter((_, i) => i !== idx)
    aplicarModelo({ ...modelo, escenas })
    setIndiceEscena((i) => Math.max(0, Math.min(i, escenas.length - 1)))
  }
  const reordenarEscena = (idx, dir) => {
    const destino = idx + dir
    if (destino < 0 || destino >= modelo.escenas.length) return
    const escenas = [...modelo.escenas]
    ;[escenas[idx], escenas[destino]] = [escenas[destino], escenas[idx]]
    aplicarModelo({ ...modelo, escenas })
    setIndiceEscena(destino)
  }
  const renombrarEscena = (idx, nombre) => {
    const escenas = modelo.escenas.map((e, i) => (i === idx ? { ...e, nombre } : e))
    aplicarModelo({ ...modelo, escenas })
  }
  const cambiarDuracionTransicion = (idx, ms) => {
    const escenas = modelo.escenas.map((e, i) => (i === idx ? { ...e, duracionTransicionMs: ms } : e))
    aplicarModelo({ ...modelo, escenas })
  }

  const dibujoEnCurso = dibujando
    ? { tipo: 'flecha', ...dibujando, color: colorDibujo, grosor: grosorDibujo, tipoLinea, estilo: estiloLinea }
    : dibujandoZona
    ? { tipo: 'zona', ...dibujandoZona, color: colorDibujo, grosor: grosorDibujo, punteada: punteadaZona }
    : poligonoEnCurso
    ? { tipo: 'poligono', ...poligonoEnCurso, color: colorDibujo, grosor: grosorDibujo }
    : trazoActual
    ? { tipo: 'trazo', points: trazoActual, color: colorDibujo, grosor: grosorDibujo }
    : null

  return (
    <div className={`pizarra-tactica ${panelColapsado ? 'panel-colapsado' : ''} ${panelLado === 'izquierda' ? 'panel-izquierda' : ''}`}>
      <div className="pizarra-cancha-col">
        <div className="pizarra-stage-wrap" ref={stageWrapRef}>
          <div className="pizarra-stage-inner" style={{ width: anchoEfectivo * escala, height: altoEfectivo * escala }}>
            <CampoLienzo
              stageRef={stageRef}
              escena={escena}
              campo={modelo.campo}
              editable={editable}
              herramienta={herramienta}
              seleccionados={seleccionados}
              patronesListos={patronesListos}
              patronCesped={patronCesped}
              dibujoEnCurso={dibujoEnCurso}
              handleCurva={handleCurva}
              escala={escala}
              onStageMouseDown={onStageMouseDown}
              onStageMouseMove={onStageMouseMove}
              onStageMouseUp={onStageMouseUp}
              onStageDblClick={cerrarPoligono}
              onClickElemento={onClickElemento}
              onHoverBorrar={onHoverElementoBorrar}
              onMoverElemento={moverElemento}
              onArrastrarHandleCurva={onArrastrarHandleCurva}
              onEditarTexto={onEditarTexto}
              onEditarNumero={onEditarNumero}
              onRotarFigura={rotarFigura}
              onRedimensionarFigura={redimensionarFigura}
              onRedimensionarZona={redimensionarZona}
              onRedimensionarImagen={redimensionarImagen}
              onRotarJugador={rotarJugador}
            />
            {editorTexto && (
              <input
                className="pizarra-editor-texto"
                autoFocus
                style={{ left: editorTexto.x * escala, top: editorTexto.y * escala, fontSize: 14 * escala }}
                value={editorTexto.valor}
                onChange={(e) => setEditorTexto({ ...editorTexto, valor: e.target.value })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    confirmarEditorTexto()
                  } else if (e.key === 'Escape') {
                    e.preventDefault()
                    cancelarEditorTexto()
                  }
                }}
                onBlur={confirmarEditorTexto}
              />
            )}
            {editorNumero && (
              <input
                className="pizarra-editor-texto pizarra-editor-numero"
                type="number"
                autoFocus
                style={{ left: editorNumero.x * escala - 16 * escala, top: editorNumero.y * escala - 12 * escala, fontSize: 14 * escala }}
                value={editorNumero.valor}
                onChange={(e) => setEditorNumero({ ...editorNumero, valor: e.target.value })}
                onFocus={(e) => e.target.select()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    confirmarEditorNumero()
                  } else if (e.key === 'Escape') {
                    e.preventDefault()
                    setEditorNumero(null)
                  }
                }}
                onBlur={confirmarEditorNumero}
              />
            )}
          </div>
        </div>
        <EscenasTimeline
          escenas={modelo.escenas}
          indiceActivo={escenaActivaIdx}
          onIrAEscena={setIndiceEscena}
          onCrear={crearEscenaDesdeActual}
          onDuplicar={duplicarEscena}
          onEliminar={eliminarEscena}
          onReordenar={reordenarEscena}
          onRenombrar={renombrarEscena}
          onCambiarDuracion={cambiarDuracionTransicion}
          onAbrirAnimacion={() => setPanelAnimacionAbierto(true)}
        />
      </div>

      {!panelColapsado && (
        <ManualControl
          campo={modelo.campo}
          herramienta={herramienta}
          onCambiarHerramienta={setHerramienta}
          onColapsar={() => setPanelColapsado(true)}
          onCambiarCampo={actualizarCampo}
          colorJugador={colorJugador}
          onCambiarColorJugador={setColorJugador}
          formaJugador={formaJugador}
          onCambiarFormaJugador={setFormaJugador}
          mostrarNumeroJugador={mostrarNumeroJugador}
          onCambiarMostrarNumeroJugador={setMostrarNumeroJugador}
          mostrarTrayectoriaJugador={mostrarTrayectoriaJugador}
          onCambiarMostrarTrayectoriaJugador={cambiarMostrarTrayectoriaJugador}
          coloresJugador={COLORES_JUGADOR}
          modoPetos={modoPetos}
          onCambiarModoPetos={activarModoPetos}
          equipoPetosActivo={equipoPetosActivo}
          onCambiarEquipoPetosActivo={setEquipoPetosActivo}
          coloresPetos={coloresPetos}
          onCambiarColorPeto={cambiarColorPeto}
          figuraEquipamiento={figuraEquipamiento}
          onCambiarFiguraEquipamiento={setFiguraEquipamiento}
          escalaFigura={escalaFigura}
          onCambiarEscalaFigura={cambiarEscalaFigura}
          escalasFigura={ESCALAS_FIGURA}
          mostrarTrayectoriaFigura={mostrarTrayectoriaFigura}
          onCambiarMostrarTrayectoriaFigura={cambiarMostrarTrayectoriaFigura}
          colorDibujo={colorDibujo}
          onCambiarColorDibujo={setColorDibujo}
          paletaDibujo={PALETA_DIBUJO}
          grosorDibujo={grosorDibujo}
          onCambiarGrosorDibujo={setGrosorDibujo}
          tamanos={TAMANOS}
          tipoLinea={tipoLinea}
          onCambiarTipoLinea={setTipoLinea}
          curva={curva}
          onCambiarCurva={setCurva}
          estiloLinea={estiloLinea}
          onCambiarEstiloLinea={setEstiloLinea}
          estructuraLinea={estructuraLinea}
          onCambiarEstructuraLinea={setEstructuraLinea}
          formaZona={formaZona}
          onCambiarFormaZona={setFormaZona}
          punteadaZona={punteadaZona}
          onCambiarPunteadaZona={setPunteadaZona}
          patronRelleno={patronRelleno}
          onCambiarPatronRelleno={(p) => {
            setPatronRelleno(p)
            if (p === 'rayas') asegurarPatronRayas(colorDibujo)
          }}
          puedeDeshacer={puedeDeshacer}
          puedeRehacer={puedeRehacer}
          onDeshacer={deshacer}
          onRehacer={rehacer}
          onExportarImagen={exportarImagen}
          onVaciarCancha={vaciarCancha}
          seleccionActiva={seleccionados.length > 0}
          seleccionMultiple={seleccionados.filter((s) => LISTAS_ALINEABLES.has(s.lista)).length >= 2}
          jugadorSeleccionadoUnico={jugadorSeleccionadoUnico}
          onDriblar={driblar}
          onEliminarSeleccion={eliminarSeleccion}
          onDuplicarSeleccion={duplicarSeleccion}
          onBloquearSeleccion={bloquearSeleccion}
          onAlinearHorizontal={() => alinearSeleccion('y')}
          onAlinearVertical={() => alinearSeleccion('x')}
          onDistribuirHorizontal={() => distribuirSeleccion('x')}
          onDistribuirVertical={() => distribuirSeleccion('y')}
          onAbrirAnimacion={() => setPanelAnimacionAbierto(true)}
          onAbrirJugadas={() => setPanelJugadasAbierto(true)}
          panelLado={panelLado}
          onCambiarLado={() => setPanelLado((l) => (l === 'derecha' ? 'izquierda' : 'derecha'))}
          onSubirImagen={agregarImagenSubida}
          onSubirElementoPersonalizado={agregarElementoPersonalizado}
          onGuardar={onGuardar}
        />
      )}
      {panelColapsado && (
        <button type="button" className="pizarra-reabrir-panel btn btn-ghost btn-sm" onClick={() => setPanelColapsado(false)}>
          ☰ Manual de Control
        </button>
      )}

      {panelAnimacionAbierto && (
        <AnimacionPanel
          escenas={modelo.escenas}
          campo={modelo.campo}
          onCerrar={() => setPanelAnimacionAbierto(false)}
          onCambiarDuracion={cambiarDuracionTransicion}
          ejercicioId={ejercicioId}
          endpointBase={endpointAnimacion}
          patronCesped={patronCesped}
        />
      )}

      {panelJugadasAbierto && (
        <JugadasPanel
          modeloActual={modelo}
          onCargar={cargarJugada}
          onCerrar={() => setPanelJugadasAbierto(false)}
          onObtenerMiniatura={obtenerMiniatura}
        />
      )}
    </div>
  )
})

export default PizarraTactica
