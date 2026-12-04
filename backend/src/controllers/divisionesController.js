const db = require("../config/db");

// Lista fija (Reserva, 4ta..9na) — para el selector global de la barra
// superior, ordenada por categoría (no alfabético).
const listarDivisiones = async (req, res) => {
  try {
    const [divisiones] = await db.query(
      "SELECT id, nombre, orden, predeterminada FROM divisiones ORDER BY orden ASC"
    );
    res.json(divisiones);
  } catch (error) {
    res.status(500).json({ message: "Error al listar las divisiones", error: error.message });
  }
};

module.exports = { listarDivisiones };
