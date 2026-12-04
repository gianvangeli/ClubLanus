const db = require("../config/db");

// Varios controllers necesitan "¿cuál es la división por defecto?" para
// taguear un registro nuevo cuando no viene division_id explícito — se
// centraliza acá, mismo rol que temporadaActiva.js pero para la división
// marcada `predeterminada` (Reserva), no una "activa" que cierra un ciclo.
async function obtenerDivisionPorDefectoId() {
  const [filas] = await db.query("SELECT id FROM divisiones WHERE predeterminada = TRUE LIMIT 1");
  return filas[0]?.id || null;
}

module.exports = { obtenerDivisionPorDefectoId };
