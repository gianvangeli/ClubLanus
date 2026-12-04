const db = require("../config/db");
const { notificarTodosLosJugadores } = require("../config/notificaciones");
const { obtenerTemporadaActivaId } = require("../utils/temporadaActiva");
const { obtenerDivisionPorDefectoId } = require("../utils/divisionActiva");

const CAMPOS_BLOQUE = [
  "fecha",
  "hora_inicio",
  "hora_fin",
  "categoria",
  "tipo_actividad",
  "titulo",
  "descripcion",
  "espacio",
  "orientacion",
  "pse",
  "objetivo",
  "espacio_trabajo",
  "jugadores_por_tarea",
];

const ESPACIOS_TRABAJO = ["completa", "media", "reducido", "gimnasio"];

// tipo_actividad es lo que ve el jugador (colorea el calendario mensual:
// general=rojo, preparador_fisico=azul, cancha=verde, viaje=amarillo).
// categoria es el campo viejo (solo 2 valores) que sigue usando la vista
// semanal del cuerpo técnico para colorear sus tarjetas: se deriva sola a
// partir de tipo_actividad, el cuerpo técnico ya no la elige directamente.
const TIPOS_ACTIVIDAD = ["general", "preparador_fisico", "cancha", "viaje"];
const derivarCategoria = (tipoActividad) => (tipoActividad === "preparador_fisico" ? "preparador_fisico" : "cuerpo_tecnico");

// mysql2 devuelve las columnas DATE como objetos Date de JS (construidos en
// hora local), no como texto: String(fecha) da algo tipo "Wed Aug 03 2026
// ...", no "2026-08-03". Se arma la fecha simple a partir de los
// componentes locales (no UTC, para no correrse un día según el huso del
// servidor) para poder comparar contra el "YYYY-MM-DD" que manda el form.
const aFechaSimple = (valor) => {
  const d = new Date(valor);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

// Alta de una semana nueva (microciclo): el cuerpo técnico elige la fecha
// de inicio y fin, no necesariamente lunes a domingo.
const crearMicrociclo = async (req, res) => {
  try {
    const { fecha_inicio, fecha_fin, nombre } = req.body;
    const creadoPor = req.usuario.id;

    if (!fecha_inicio || !fecha_fin) {
      return res.status(400).json({ message: "Inicio y fin de semana son obligatorios" });
    }
    if (new Date(fecha_fin) < new Date(fecha_inicio)) {
      return res.status(400).json({ message: "El fin de semana no puede ser anterior al inicio" });
    }

    const temporadaId = req.body.temporada_id || (await obtenerTemporadaActivaId());
    const divisionId = req.body.division_id || (await obtenerDivisionPorDefectoId());

    const [result] = await db.query(
      "INSERT INTO microciclos (fecha_inicio, fecha_fin, temporada_id, division_id, nombre, creado_por) VALUES (?, ?, ?, ?, ?, ?)",
      [fecha_inicio, fecha_fin, temporadaId, divisionId, nombre || null, creadoPor]
    );

    await notificarTodosLosJugadores(
      "calendario",
      "Se subió una nueva planificación semanal",
      "/calendario"
    );

    res.status(201).json({ message: "Semana creada correctamente", microciclo_id: result.insertId });
  } catch (error) {
    res.status(500).json({ message: "Error al crear la semana", error: error.message });
  }
};

// Listado de semanas cargadas, más reciente primero.
const listarMicrociclos = async (req, res) => {
  try {
    const temporadaId = req.query.temporada_id || (await obtenerTemporadaActivaId());
    const divisionId = req.query.division_id || (await obtenerDivisionPorDefectoId());
    const [microciclos] = await db.query(
      `SELECT id, fecha_inicio, fecha_fin, nombre, creado_en FROM microciclos
       WHERE temporada_id <=> ? AND division_id <=> ?
       ORDER BY fecha_inicio DESC, id DESC`,
      [temporadaId, divisionId]
    );
    res.json(microciclos);
  } catch (error) {
    res.status(500).json({ message: "Error al listar las semanas", error: error.message });
  }
};

// Detalle de una semana con todos sus bloques, ordenados por día y horario.
const obtenerMicrociclo = async (req, res) => {
  try {
    const { id } = req.params;

    const [microciclos] = await db.query("SELECT * FROM microciclos WHERE id = ?", [id]);
    if (microciclos.length === 0) {
      return res.status(404).json({ message: "Semana no encontrada" });
    }

    const [bloques] = await db.query(
      `SELECT * FROM microciclo_bloques WHERE microciclo_id = ? ORDER BY fecha ASC, hora_inicio ASC`,
      [id]
    );

    res.json({ ...microciclos[0], bloques });
  } catch (error) {
    res.status(500).json({ message: "Error al obtener la semana", error: error.message });
  }
};

// Calendario mensual del jugador: todos los bloques cuya fecha cae en el
// mes pedido, sin importar a qué microciclo (semana) pertenecen — el
// jugador navega mes a mes, no semana por semana. Solo los campos
// "públicos" que ya se veían en la tarjeta compacta / PDF: nunca
// descripción, espacio, orientación, PSE ni jugadores por tarea (trabajo
// interno del cuerpo técnico).
const obtenerBloquesMesJugador = async (req, res) => {
  try {
    const anio = Number(req.query.anio);
    const mes = Number(req.query.mes);

    if (!anio || !mes || mes < 1 || mes > 12) {
      return res.status(400).json({ message: "Año y mes son obligatorios" });
    }

    const desde = `${anio}-${String(mes).padStart(2, "0")}-01`;

    const [bloques] = await db.query(
      `SELECT id, fecha, hora_inicio, hora_fin, titulo, objetivo, tipo_actividad, espacio_trabajo
       FROM microciclo_bloques
       WHERE fecha >= ? AND fecha < DATE_ADD(?, INTERVAL 1 MONTH)
       ORDER BY fecha ASC, hora_inicio ASC`,
      [desde, desde]
    );

    res.json(bloques);
  } catch (error) {
    res.status(500).json({ message: "Error al obtener el calendario", error: error.message });
  }
};

const eliminarMicrociclo = async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await db.query("DELETE FROM microciclos WHERE id = ?", [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Semana no encontrada" });
    }
    res.json({ message: "Semana eliminada correctamente" });
  } catch (error) {
    res.status(500).json({ message: "Error al eliminar la semana", error: error.message });
  }
};

// Agrega un bloque de trabajo a un día de la semana (horario libre, no hay
// franjas fijas: cada bloque tiene su propio hora_inicio/hora_fin).
const crearBloque = async (req, res) => {
  try {
    const { microcicloId } = req.params;
    const { fecha, hora_inicio, tipo_actividad } = req.body;
    const creadoPor = req.usuario.id;

    const [microciclos] = await db.query("SELECT id, fecha_inicio, fecha_fin FROM microciclos WHERE id = ?", [microcicloId]);
    if (microciclos.length === 0) {
      return res.status(404).json({ message: "Semana no encontrada" });
    }

    if (!fecha || !hora_inicio || !tipo_actividad) {
      return res.status(400).json({ message: "Fecha, horario de inicio y tipo de actividad son obligatorios" });
    }
    if (!TIPOS_ACTIVIDAD.includes(tipo_actividad)) {
      return res.status(400).json({ message: "Tipo de actividad inválido" });
    }
    if (req.body.espacio_trabajo && !ESPACIOS_TRABAJO.includes(req.body.espacio_trabajo)) {
      return res.status(400).json({ message: "Espacio de trabajo inválido" });
    }
    const { fecha_inicio: desde, fecha_fin: hasta } = microciclos[0];
    if (fecha < aFechaSimple(desde) || fecha > aFechaSimple(hasta)) {
      return res.status(400).json({ message: "La fecha del bloque tiene que estar dentro de la semana" });
    }

    req.body.categoria = derivarCategoria(tipo_actividad);

    const columnas = CAMPOS_BLOQUE.join(", ");
    const placeholders = CAMPOS_BLOQUE.map(() => "?").join(", ");
    const valores = CAMPOS_BLOQUE.map((campo) => req.body[campo] || null);

    const [result] = await db.query(
      `INSERT INTO microciclo_bloques (microciclo_id, ${columnas}, creado_por) VALUES (?, ${placeholders}, ?)`,
      [microcicloId, ...valores, creadoPor]
    );

    res.status(201).json({ message: "Bloque agregado correctamente", bloque_id: result.insertId });
  } catch (error) {
    res.status(500).json({ message: "Error al agregar el bloque", error: error.message });
  }
};

const actualizarBloque = async (req, res) => {
  try {
    const { bloqueId } = req.params;
    const { tipo_actividad } = req.body;

    if (tipo_actividad && !TIPOS_ACTIVIDAD.includes(tipo_actividad)) {
      return res.status(400).json({ message: "Tipo de actividad inválido" });
    }
    if (req.body.espacio_trabajo && !ESPACIOS_TRABAJO.includes(req.body.espacio_trabajo)) {
      return res.status(400).json({ message: "Espacio de trabajo inválido" });
    }

    if (tipo_actividad) {
      req.body.categoria = derivarCategoria(tipo_actividad);
    }

    const asignaciones = CAMPOS_BLOQUE.map((campo) => `${campo} = ?`).join(", ");
    const valores = CAMPOS_BLOQUE.map((campo) => req.body[campo] || null);

    const [result] = await db.query(`UPDATE microciclo_bloques SET ${asignaciones} WHERE id = ?`, [...valores, bloqueId]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Bloque no encontrado" });
    }

    res.json({ message: "Bloque actualizado correctamente" });
  } catch (error) {
    res.status(500).json({ message: "Error al actualizar el bloque", error: error.message });
  }
};

const eliminarBloque = async (req, res) => {
  try {
    const { bloqueId } = req.params;
    const [result] = await db.query("DELETE FROM microciclo_bloques WHERE id = ?", [bloqueId]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Bloque no encontrado" });
    }
    res.json({ message: "Bloque eliminado correctamente" });
  } catch (error) {
    res.status(500).json({ message: "Error al eliminar el bloque", error: error.message });
  }
};

module.exports = {
  crearMicrociclo,
  listarMicrociclos,
  obtenerMicrociclo,
  eliminarMicrociclo,
  crearBloque,
  actualizarBloque,
  eliminarBloque,
  obtenerBloquesMesJugador,
};
