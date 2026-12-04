import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import api from '../api/client'
import { useAuth } from './AuthContext'

const DivisionContext = createContext(null)

// Selector global de división (Reserva, 4ta..9na): mismo mecanismo que
// TemporadaContext, pero sin "activa" (todas las divisiones están vigentes
// a la vez) ni botón de creación (la lista es fija). Se persiste en
// localStorage; si la guardada ya no existe, cae a la `predeterminada`
// (Reserva).
export function DivisionProvider({ children }) {
  const { usuario, esCuerpoTecnico } = useAuth()
  const [divisiones, setDivisiones] = useState([])
  const [divisionId, setDivisionIdState] = useState(() => {
    const guardada = localStorage.getItem('division_id')
    return guardada ? Number(guardada) : null
  })
  const [cargando, setCargando] = useState(true)

  const cargarDivisiones = () => {
    if (!usuario || !esCuerpoTecnico) {
      setCargando(false)
      return
    }
    setCargando(true)
    api
      .get('/divisiones')
      .then(({ data }) => {
        setDivisiones(data)
        setDivisionIdState((actual) => {
          if (actual && data.some((d) => d.id === actual)) return actual
          const predeterminada = data.find((d) => d.predeterminada)
          return predeterminada ? predeterminada.id : data[0]?.id || null
        })
      })
      .catch(() => {})
      .finally(() => setCargando(false))
  }

  useEffect(cargarDivisiones, [usuario, esCuerpoTecnico])

  const setDivisionId = (id) => {
    setDivisionIdState(id)
    localStorage.setItem('division_id', String(id))
  }

  const value = useMemo(
    () => ({ divisiones, divisionId, setDivisionId, cargando }),
    [divisiones, divisionId, cargando]
  )

  return <DivisionContext.Provider value={value}>{children}</DivisionContext.Provider>
}

export function useDivision() {
  const ctx = useContext(DivisionContext)
  if (!ctx) throw new Error('useDivision debe usarse dentro de DivisionProvider')
  return ctx
}
