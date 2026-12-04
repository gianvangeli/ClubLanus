const db = require("../config/db");

// Lista todas las temporadas (para el selector global de la barra
// superior) — la más nueva primero.
const listarTemporadas = async (req, res) => {
  try {
    const [temporadas] = await db.query(
      "SELECT id, nombre, activa, creado_en FROM temporadas ORDER BY id DESC"
    );
    res.json(temporadas);
  } catch (error) {
    res.status(500).json({ message: "Error al listar las temporadas", error: error.message });
  }
};

// Alta de una temporada nueva (ej. "2028"): la marca como activa (y
// desmarca la anterior) y copia automáticamente el plantel completo de la
// temporada que dejó de ser la activa — así nadie hay que volver a
// cargarlo, igual que se hizo a mano la primera vez (ver
// backend/scripts/migrar-temporada-2026-2027.js).
const crearTemporada = async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { nombre } = req.body;
    if (!nombre || !nombre.trim()) {
      return res.status(400).json({ message: "El nombre de la temporada es obligatorio" });
    }

    const [existentes] = await conn.query("SELECT id FROM temporadas WHERE nombre = ?", [nombre.trim()]);
    if (existentes.length > 0) {
      return res.status(409).json({ message: "Ya existe una temporada con ese nombre" });
    }

    await conn.beginTransaction();

    const [anteriorActiva] = await conn.query("SELECT id FROM temporadas WHERE activa = TRUE LIMIT 1");
    const temporadaAnteriorId = anteriorActiva[0]?.id || null;

    const [result] = await conn.query(
      "INSERT INTO temporadas (nombre, activa) VALUES (?, TRUE)",
      [nombre.trim()]
    );
    const temporadaNuevaId = result.insertId;

    await conn.query("UPDATE temporadas SET activa = (id = ?)", [temporadaNuevaId]);

    if (temporadaAnteriorId) {
      const [jugadoresActivos] = await conn.query(
        "SELECT jugador_id FROM jugador_temporada WHERE temporada_id = ?",
        [temporadaAnteriorId]
      );
      for (const { jugador_id: jugadorId } of jugadoresActivos) {
        await conn.query(
          "INSERT IGNORE INTO jugador_temporada (jugador_id, temporada_id) VALUES (?, ?)",
          [jugadorId, temporadaNuevaId]
        );
      }
    }

    await conn.commit();

    res.status(201).json({ message: "Temporada creada correctamente", id: temporadaNuevaId });
  } catch (error) {
    await conn.rollback();
    res.status(500).json({ message: "Error al crear la temporada", error: error.message });
  } finally {
    conn.release();
  }
};

module.exports = { listarTemporadas, crearTemporada };
