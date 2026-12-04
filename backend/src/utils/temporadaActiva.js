const db = require("../config/db");

// Varios controllers necesitan "¿cuál es la temporada activa?" para
// taguear un registro nuevo cuando no viene temporada_id explícito en el
// body — se centraliza acá para no repetir la misma query en cada uno.
async function obtenerTemporadaActivaId() {
  const [filas] = await db.query("SELECT id FROM temporadas WHERE activa = TRUE LIMIT 1");
  return filas[0]?.id || null;
}

module.exports = { obtenerTemporadaActivaId };
