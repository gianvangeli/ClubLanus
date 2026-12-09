import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTemporada } from '../context/TemporadaContext'
import { useDivision } from '../context/DivisionContext'
import api from '../api/client'
import EscudoClub from './EscudoClub'
import NotificacionesCampana from './NotificacionesCampana'
import MenuJugador from './MenuJugador'
import UsuarioMenu from './UsuarioMenu'
import './Layout.css'

export default function Layout() {
  const { usuario, esCuerpoTecnico, logout } = useAuth()
  const navigate = useNavigate()
  const esJugador = usuario?.rol === 'jugador'

  const salir = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="layout">
      <header className="navbar">
        <div className="navbar-brand">
          <EscudoClub size={36} variante="blanco" />
          <div className="navbar-brand-text">
            <strong>Club Atlético Lanús</strong>
            <span>Plataforma de Jugadores</span>
          </div>
        </div>

        <nav className="navbar-links">
          {esCuerpoTecnico ? (
            <>
              <NavLink to="/admin/general" className="navbar-link">
                General
              </NavLink>
              <NavLink to="/admin/jugadores" className="navbar-link">
                Jugadores
              </NavLink>
              <NavLink to="/admin/biblioteca" className="navbar-link">
                Biblioteca
              </NavLink>
              {usuario?.ve_estadisticas !== false && (
                <NavLink to="/admin/estadisticas-partido" className="navbar-link">
                  Estadísticas
                </NavLink>
              )}
              <NavLink to="/entrenamientos" className="navbar-link">
                Entrenamientos
              </NavLink>
              <NavLink to="/admin/calendario" className="navbar-link">
                Calendario
              </NavLink>
            </>
          ) : usuario?.rol === 'psicologo' ? (
            <NavLink to="/psicologia" className="navbar-link">
              Psicología
            </NavLink>
          ) : (
            <>
              <NavLink to="/biblioteca" className="navbar-link">
                Biblioteca
              </NavLink>
              <NavLink to="/mis-videos" className="navbar-link">
                Videos
              </NavLink>
              <MenuJugador />
            </>
          )}
        </nav>

        <div className="navbar-user">
          {esCuerpoTecnico && <SelectorDivision />}
          {esCuerpoTecnico && <SelectorTemporada esAdmin={usuario?.rol === 'admin'} />}
          {esJugador && (
            <>
              <NotificacionesCampana />
              <span className="navbar-divisor" />
            </>
          )}
          <UsuarioMenu usuario={usuario} onSalir={salir} />
        </div>
      </header>

      <main>
        <Outlet />
      </main>
    </div>
  )
}

// Selector global de división (Reserva, 4ta..9na): cambia qué ven
// Jugadores, Entrenamientos, Estadísticas y Calendario en toda la app —
// separado del de Temporada a propósito (dos pills independientes, nunca
// un texto combinado tipo "4ta 2027"). Sin botón de creación: la lista es
// fija.
function SelectorDivision() {
  const { divisiones, divisionId, setDivisionId, cargando, restringido } = useDivision()

  if (cargando || divisiones.length === 0) return null

  return (
    <div className="navbar-division">
      <select
        className="navbar-division-select"
        value={divisionId || ''}
        onChange={(e) => setDivisionId(Number(e.target.value))}
        disabled={restringido}
        title={restringido ? 'Esta cuenta solo tiene acceso a esta división' : 'División'}
      >
        {divisiones.map((d) => (
          <option key={d.id} value={d.id}>
            {d.nombre}
          </option>
        ))}
      </select>
    </div>
  )
}

// Selector global de temporada (2026/2027/...): cambia qué ven Jugadores,
// Entrenamientos, Estadísticas y Calendario en toda la app. "+ Nueva
// temporada" (solo admin) crea la siguiente y copia el plantel actual
// automáticamente (ver crearTemporada en el backend) — no hay que volver
// a cargar a nadie.
function SelectorTemporada({ esAdmin }) {
  const { temporadas, temporadaId, setTemporadaId, cargando, restringido, recargarTemporadas } = useTemporada()
  const [creando, setCreando] = useState(false)

  const crearTemporada = async () => {
    const nombre = window.prompt('Nombre de la temporada nueva (ej. "2028"):')
    if (!nombre || !nombre.trim()) return
    setCreando(true)
    try {
      const { data } = await api.post('/temporadas', { nombre: nombre.trim() })
      recargarTemporadas()
      setTemporadaId(data.id)
    } catch (err) {
      window.alert(err?.response?.data?.message || 'No se pudo crear la temporada')
    } finally {
      setCreando(false)
    }
  }

  if (cargando || temporadas.length === 0) return null

  return (
    <div className="navbar-temporada">
      <select
        className="navbar-temporada-select"
        value={temporadaId || ''}
        onChange={(e) => setTemporadaId(Number(e.target.value))}
        disabled={restringido}
        title={restringido ? 'Esta cuenta solo tiene acceso a esta temporada' : 'Temporada'}
      >
        {temporadas.map((t) => (
          <option key={t.id} value={t.id}>
            Temporada {t.nombre}
          </option>
        ))}
      </select>
      {esAdmin && !restringido && (
        <button
          type="button"
          className="navbar-temporada-nueva"
          title="Crear una temporada nueva"
          onClick={crearTemporada}
          disabled={creando}
        >
          +
        </button>
      )}
    </div>
  )
}
