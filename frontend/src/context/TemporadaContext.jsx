import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import api from '../api/client'
import { useAuth } from './AuthContext'

const TemporadaContext = createContext(null)

// Selector global de temporada (2026/2027/...): solo tiene sentido para
// cuerpo técnico (el jugador no elige, siempre ve la temporada activa del
// lado del backend). Se persiste en localStorage para no tener que elegir
// de nuevo en cada visita, pero si la guardada ya no existe (o es la
// primera vez), cae a la que el backend marca como `activa`.
export function TemporadaProvider({ children }) {
  const { usuario, esCuerpoTecnico } = useAuth()
  // Cuenta restringida a una sola temporada (ver migración 064 y
  // verificarToken en el backend, que es quien realmente garantiza esto —
  // acá solo evitamos mostrar un selector que de última no cambia nada).
  const restringido = !!usuario?.temporada_id
  const [temporadas, setTemporadas] = useState([])
  const [temporadaId, setTemporadaIdState] = useState(() => {
    const guardada = localStorage.getItem('temporada_id')
    return guardada ? Number(guardada) : null
  })
  const [cargando, setCargando] = useState(true)

  const cargarTemporadas = () => {
    if (!usuario || !esCuerpoTecnico) {
      setCargando(false)
      return
    }
    setCargando(true)
    api
      .get('/temporadas')
      .then(({ data }) => {
        setTemporadas(data)
        setTemporadaIdState((actual) => {
          if (restringido) return usuario.temporada_id
          if (actual && data.some((t) => t.id === actual)) return actual
          const activa = data.find((t) => t.activa)
          return activa ? activa.id : data[0]?.id || null
        })
      })
      .catch(() => {})
      .finally(() => setCargando(false))
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(cargarTemporadas, [usuario, esCuerpoTecnico])

  const setTemporadaId = (id) => {
    if (restringido) return
    setTemporadaIdState(id)
    localStorage.setItem('temporada_id', String(id))
  }

  const value = useMemo(
    () => ({ temporadas, temporadaId, setTemporadaId, cargando, restringido, recargarTemporadas: cargarTemporadas }),
    [temporadas, temporadaId, cargando, restringido]
  )

  return <TemporadaContext.Provider value={value}>{children}</TemporadaContext.Provider>
}

export function useTemporada() {
  const ctx = useContext(TemporadaContext)
  if (!ctx) throw new Error('useTemporada debe usarse dentro de TemporadaProvider')
  return ctx
}
