// Migración de datos (no de estructura — eso ya lo hizo
// 061_temporadas.sql) para arrancar el sistema de temporadas: crea 2026 y
// 2027, manda todo lo ya cargado a 2026 (es el ciclo que se cierra), y
// copia el plantel completo a 2027 (carry-forward: nadie hay que volver a
// cargarlo). Se corre una sola vez:
//   node scripts/migrar-temporada-2026-2027.js

require("dotenv").config({ quiet: true });
const db = require("../src/config/db");

async function obtenerOCrearTemporada(nombre, activa) {
  const [existentes] = await db.query("SELECT id FROM temporadas WHERE nombre = ?", [nombre]);
  if (existentes.length > 0) return existentes[0].id;
  const [result] = await db.query("INSERT INTO temporadas (nombre, activa) VALUES (?, ?)", [nombre, activa]);
  return result.insertId;
}

async function main() {
  const id2026 = await obtenerOCrearTemporada("2026", false);
  const id2027 = await obtenerOCrearTemporada("2027", true);
  // Por si 2027 ya existía de una corrida anterior del script: asegura que
  // sea la única activa.
  await db.query("UPDATE temporadas SET activa = (id = ?)", [id2027]);
  console.log(`Temporadas: 2026 -> id ${id2026} · 2027 -> id ${id2027} (activa)`);

  const tablas = ["entrenamientos", "ejercicios_tacticos", "estadisticas_partido", "microciclos"];
  for (const tabla of tablas) {
    const [result] = await db.query(
      `UPDATE ${tabla} SET temporada_id = ? WHERE temporada_id IS NULL`,
      [id2026]
    );
    console.log(`${tabla}: ${result.affectedRows} fila(s) asignadas a 2026`);
  }

  const [jugadores] = await db.query("SELECT id FROM jugadores");
  let copiados2026 = 0;
  let copiados2027 = 0;
  for (const { id: jugadorId } of jugadores) {
    const [r1] = await db.query(
      "INSERT IGNORE INTO jugador_temporada (jugador_id, temporada_id) VALUES (?, ?)",
      [jugadorId, id2026]
    );
    if (r1.affectedRows > 0) copiados2026++;
    const [r2] = await db.query(
      "INSERT IGNORE INTO jugador_temporada (jugador_id, temporada_id) VALUES (?, ?)",
      [jugadorId, id2027]
    );
    if (r2.affectedRows > 0) copiados2027++;
  }
  console.log(`Jugadores (${jugadores.length} en total): sumados a 2026: ${copiados2026} · sumados a 2027: ${copiados2027}`);

  console.log("\nListo. A partir de ahora entrenamientos/ejercicios_tacticos/estadisticas_partido/microciclos ya pueden pasar a NOT NULL si se quiere (opcional).");
  process.exit(0);
}

main().catch((error) => {
  console.error("Error en la migración de temporadas:", error);
  process.exit(1);
});
