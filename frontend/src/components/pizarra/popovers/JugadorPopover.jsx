const FORMAS = [
  { valor: 'camiseta', etiqueta: 'Camiseta' },
  { valor: 'circulo', etiqueta: 'Círculo' },
]

// Popover de la herramienta "Jugador" (antes sección inline "Generic
// Player" del panel ancho): color de la ficha, forma (camiseta/círculo) y
// si muestra número.
export default function JugadorPopover({
  coloresJugador, colorJugador, onCambiarColorJugador,
  formaJugador, onCambiarFormaJugador,
  mostrarNumeroJugador, onCambiarMostrarNumeroJugador,
  mostrarTrayectoriaJugador, onCambiarMostrarTrayectoriaJugador,
  modoPetos, onCambiarModoPetos, equipoPetosActivo, onCambiarEquipoPetosActivo, coloresPetos, onCambiarColorPeto,
  onElegirColor,
  onCerrar,
}) {
  return (
    <div className="pizarra-popover" onMouseLeave={onCerrar}>
      <div className="pizarra-popover-titulo">Jugador</div>

      <div className="pizarra-popover-seccion">
        <label className="mc-check">
          <input type="checkbox" checked={modoPetos} onChange={(e) => onCambiarModoPetos(e.target.checked)} /> Petos, modo rápido
        </label>
        {modoPetos && (
          <>
            <p className="pizarra-popover-ayuda">Elegí el equipo activo y tocá cada jugador de la cancha para pintarlo de una.</p>
            <div className="pizarra-popover-fila">
              {['A', 'B'].map((equipo) => (
                <button
                  key={equipo}
                  type="button"
                  className={`mc-peto-equipo ${equipoPetosActivo === equipo ? 'activo' : ''}`}
                  style={{ background: coloresPetos[equipo] }}
                  onClick={() => onCambiarEquipoPetosActivo(equipo)}
                >
                  Equipo {equipo}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="pizarra-popover-seccion">
        <span className="pizarra-popover-label">{modoPetos ? `Color del Equipo ${equipoPetosActivo}` : 'Color'}</span>
        <div className="mc-grilla-jugadores">
          {coloresJugador.map((c) => (
            <button
              key={c}
              type="button"
              className={`mc-swatch-jugador ${(modoPetos ? coloresPetos[equipoPetosActivo] : colorJugador) === c ? 'activo' : ''}`}
              style={{ background: c }}
              title={modoPetos ? `Color del Equipo ${equipoPetosActivo}` : 'Agregar jugador — click en la cancha para colocarlo'}
              onClick={() => {
                if (modoPetos) {
                  onCambiarColorPeto(equipoPetosActivo, c)
                } else {
                  onCambiarColorJugador(c)
                  onElegirColor?.()
                }
              }}
            />
          ))}
        </div>
      </div>

      <div className="pizarra-popover-seccion">
        <span className="pizarra-popover-label">Forma</span>
        <div className="pizarra-popover-fila">
          {FORMAS.map((f) => (
            <button
              key={f.valor}
              type="button"
              className={`btn btn-sm ${formaJugador === f.valor ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onCambiarFormaJugador(f.valor)}
            >
              {f.etiqueta}
            </button>
          ))}
        </div>
      </div>

      <label className="mc-check">
        <input type="checkbox" checked={mostrarNumeroJugador} onChange={(e) => onCambiarMostrarNumeroJugador(e.target.checked)} /> Con número
      </label>
      <label className="mc-check" title="Al animar, deja una estela desvaneciéndose detrás del jugador mientras se mueve">
        <input type="checkbox" checked={mostrarTrayectoriaJugador} onChange={(e) => onCambiarMostrarTrayectoriaJugador(e.target.checked)} /> Mostrar trayectoria al animar
      </label>
      <p className="pizarra-popover-ayuda">Si hay jugadores seleccionados en la cancha, se aplica a esos; si no, define si la próxima ficha que coloques lo trae de entrada.</p>
    </div>
  )
}
