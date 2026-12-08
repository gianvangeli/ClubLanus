const db = require("../config/db");
const { guardarArchivoDesdeRuta, servirArchivo, eliminarArchivo } = require("../config/storage");
const { tipoDeArchivoPizarra } = require("../middlewares/uploadPizarraMiddleware");
const { obtenerTemporadaActivaId } = require("../utils/temporadaActiva");
const { obtenerDivisionPorDefectoId } = require("../utils/divisionActiva");

// Taxonomía fija de "Entrenamientos desglosados" (exclusivo del cuerpo
// técnico). "Rondos" quedó reducido a sus 4 subdivisiones por minutos; el
// resto de lo que antes eran subcategorías de rondos ahora son categorías
// propias de primer nivel, sin subdivisión (array vacío). Si en el futuro
// se agrega una categoría o sub-categoría nueva, alcanza con sumarla acá
// (no requiere migración, categoria/subcategoria son texto).
const SUBCATEGORIAS = {
  rondos: ["+5", "+10", "+15", "+20"],
  posesiones: ["+5", "+10", "+15", "+20"],
  salidas_progresivas: [],
  ruta_de_pases: [],
  especifico_ofensivo: [],
  especifico_defensivo: [],
  preestablecido: [],
  ejercicios_individuales: ["Defensores", "Mediocampistas", "Arqueros"],
  // "ABP en contra/a favor" dejó de ser una sub-categoría acá (se mezclaba
  // con un eje distinto: córner/tiro libre vs. a favor/en contra) — ahora
  // es su propio campo `favor_contra`, ver crearEjercicioTactico.
  pelota_parada: [
    "Corner por derecha",
    "Corner por izquierda",
    "Tiro libre lateral",
    "Tiro libre semi-frontal",
    "Tiro libre frontal",
  ],
  duelos: [],
  inicios: [],
  presiones: [],
};

const CATEGORIAS = Object.keys(SUBCATEGORIAS);

// Si la categoría no tiene subdivisiones, la subcategoría debe venir vacía
// (no se exige que esté en una lista, porque no hay lista).
const validarCategoria = (categoria, subcategoria) => {
  if (!CATEGORIAS.includes(categoria)) return "Categoría inválida";
  const opciones = SUBCATEGORIAS[categoria];
  if (opciones.length > 0 && !opciones.includes(subcategoria)) return "Sub-categoría inválida";
  return null;
};

// Devuelve la taxonomía (para armar los botones de categoría/sub-categoría)
// más la cantidad de ejercicios ya cargados por categoría, para mostrar en
// las tarjetas de selección (ver EjerciciosTacticos.jsx).
const listarCategorias = async (req, res) => {
  try {
    const temporadaId = req.query.temporada_id || (await obtenerTemporadaActivaId());
    const divisionId = req.query.division_id || (await obtenerDivisionPorDefectoId());
    const [filas] = await db.query(
      `SELECT categoria, COUNT(*) AS cantidad FROM ejercicios_tacticos
       WHERE temporada_id <=> ? AND division_id <=> ?
       GROUP BY categoria`,
      [temporadaId, divisionId]
    );
    const cantidades = Object.fromEntries(filas.map((f) => [f.categoria, f.cantidad]));
    const categorias = Object.fromEntries(
      CATEGORIAS.map((c) => [c, { subcategorias: SUBCATEGORIAS[c], cantidad: cantidades[c] || 0 }])
    );
    res.json(categorias);
  } catch (error) {
    res.status(500).json({ message: "Error al listar las categorías", error: error.message });
  }
};

// Alta de un ejercicio táctico (video corto + pizarra) dentro de una
// categoría/sub-categoría fija. Se acumulan cronológicamente, no se
// sobrescriben entre sí.
const crearEjercicioTactico = async (req, res) => {
  try {
    const { categoria, titulo, fecha, descripcion, contenido_json, cantidad_jugadores, duracion_minutos, url_video, dibujo_json } = req.body;
    const creadoPor = req.usuario.id;
    const subcategoria = SUBCATEGORIAS[categoria]?.length > 0 ? req.body.subcategoria : null;
    // Solo tiene sentido para ABP (pelota_parada) — para cualquier otra
    // categoría se ignora, aunque llegue en el body.
    const favorContra = categoria === "pelota_parada" && ["favor", "contra"].includes(req.body.favor_contra)
      ? req.body.favor_contra
      : null;

    const errorCategoria = validarCategoria(categoria, subcategoria);
    if (errorCategoria) {
      return res.status(400).json({ message: errorCategoria });
    }
    if (!titulo) {
      return res.status(400).json({ message: "El título es obligatorio" });
    }
    if (categoria === "pelota_parada" && !favorContra) {
      return res.status(400).json({ message: "Elegí si la acción a balón parado es a favor o en contra" });
    }

    const temporadaId = req.body.temporada_id || (await obtenerTemporadaActivaId());
    const divisionId = req.body.division_id || (await obtenerDivisionPorDefectoId());

    let videoTipo = null;
    let videoUrl = null;
    let videoNombre = null;

    const archivoVideo = (req.files?.video || [])[0];
    if (archivoVideo) {
      videoTipo = "archivo";
      videoUrl = await guardarArchivoDesdeRuta(archivoVideo.path, "ejercicios-tacticos", archivoVideo.originalname);
      videoNombre = archivoVideo.originalname;
    } else if (url_video && url_video.trim()) {
      videoTipo = "link";
      videoUrl = url_video.trim();
    }

    // Pizarra táctica: dibujada (dibujo_json) o subida como imagen/video ya
    // armado, mutuamente excluyentes.
    let dibujoGuardar = null;
    let pizarraModo = null;
    let pizarraArchivoUrl = null;
    let pizarraArchivoTipo = null;
    let pizarraArchivoNombre = null;

    const archivoPizarra = (req.files?.pizarra_archivo || [])[0];
    if (archivoPizarra) {
      pizarraModo = "archivo";
      pizarraArchivoUrl = await guardarArchivoDesdeRuta(archivoPizarra.path, "pizarras", archivoPizarra.originalname);
      pizarraArchivoTipo = tipoDeArchivoPizarra(archivoPizarra.mimetype);
      pizarraArchivoNombre = archivoPizarra.originalname;
    } else if (dibujo_json) {
      try {
        JSON.parse(dibujo_json);
        dibujoGuardar = dibujo_json;
        pizarraModo = "dibujo";
      } catch {
        return res.status(400).json({ message: "La pizarra táctica no tiene un formato válido" });
      }
    }

    const [result] = await db.query(
      `INSERT INTO ejercicios_tacticos
       (categoria, temporada_id, division_id, subcategoria, favor_contra, titulo, fecha, descripcion, contenido_json, cantidad_jugadores, duracion_minutos,
        video_tipo, video_url, video_nombre_original,
        dibujo_json, pizarra_modo, pizarra_archivo_url, pizarra_archivo_tipo, pizarra_archivo_nombre_original, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        categoria,
        temporadaId,
        divisionId,
        subcategoria,
        favorContra,
        titulo,
        fecha || null,
        descripcion || null,
        contenido_json ? (typeof contenido_json === "string" ? contenido_json : JSON.stringify(contenido_json)) : null,
        cantidad_jugadores || null,
        duracion_minutos || null,
        videoTipo,
        videoUrl,
        videoNombre,
        dibujoGuardar,
        pizarraModo,
        pizarraArchivoUrl,
        pizarraArchivoTipo,
        pizarraArchivoNombre,
        creadoPor,
      ]
    );

    res.status(201).json({ message: "Ejercicio táctico creado correctamente", id: result.insertId });
  } catch (error) {
    res.status(500).json({ message: "Error al crear el ejercicio táctico", error: error.message });
  }
};

// Listado de una categoría/sub-categoría puntual (exclusivo del cuerpo técnico).
const listarEjerciciosTacticos = async (req, res) => {
  try {
    const { categoria } = req.query;
    const subcategoria = req.query.subcategoria || null;
    // Solo se usa (y solo tiene sentido) en pelota_parada — en el resto de
    // las categorías viene null y el filtro <=> lo deja sin efecto.
    const favorContra = req.query.favor_contra || null;

    const errorCategoria = validarCategoria(categoria, subcategoria);
    if (errorCategoria) {
      return res.status(400).json({ message: errorCategoria });
    }

    const temporadaId = req.query.temporada_id || (await obtenerTemporadaActivaId());
    const divisionId = req.query.division_id || (await obtenerDivisionPorDefectoId());

    const [ejercicios] = await db.query(
      `SELECT id, titulo, fecha, favor_contra, cantidad_jugadores, duracion_minutos, creado_en
       FROM ejercicios_tacticos
       WHERE categoria = ? AND subcategoria <=> ? AND favor_contra <=> ? AND temporada_id <=> ? AND division_id <=> ?
       ORDER BY fecha DESC, id DESC`,
      [categoria, subcategoria, favorContra, temporadaId, divisionId]
    );

    res.json(ejercicios);
  } catch (error) {
    res.status(500).json({ message: "Error al listar los ejercicios tácticos", error: error.message });
  }
};

const obtenerEjercicioTactico = async (req, res) => {
  try {
    const { id } = req.params;

    const [ejercicios] = await db.query(
      `SELECT id, categoria, subcategoria, favor_contra, titulo, fecha, descripcion, contenido_json, cantidad_jugadores,
              duracion_minutos, video_tipo, video_url, video_nombre_original, animacion_video_url, dibujo_json,
              dibujo_thumbnail, pizarra_modo, pizarra_archivo_tipo, pizarra_archivo_nombre_original, creado_por, creado_en
       FROM ejercicios_tacticos WHERE id = ?`,
      [id]
    );
    if (ejercicios.length === 0) {
      return res.status(404).json({ message: "Ejercicio táctico no encontrado" });
    }

    const ejercicio = ejercicios[0];
    ejercicio.dibujo_json = ejercicio.dibujo_json ? JSON.parse(ejercicio.dibujo_json) : null;
    ejercicio.contenido_json =
      typeof ejercicio.contenido_json === "string" ? JSON.parse(ejercicio.contenido_json) : ejercicio.contenido_json;

    res.json(ejercicio);
  } catch (error) {
    res.status(500).json({ message: "Error al obtener el ejercicio táctico", error: error.message });
  }
};

// Edita los datos y/o la pizarra táctica (dibujada o por archivo) de un
// ejercicio ya cargado.
const actualizarEjercicioTactico = async (req, res) => {
  try {
    const { id } = req.params;
    const { dibujo_json, dibujo_thumbnail } = req.body;

    const [ejercicios] = await db.query(
      "SELECT categoria, pizarra_archivo_url, video_tipo, video_url FROM ejercicios_tacticos WHERE id = ?",
      [id]
    );
    if (ejercicios.length === 0) {
      return res.status(404).json({ message: "Ejercicio táctico no encontrado" });
    }

    // Igual que al crear: solo tiene sentido para ABP, se ignora en el
    // resto de las categorías aunque llegue en el body.
    const favorContra =
      ejercicios[0].categoria === "pelota_parada" && ["favor", "contra"].includes(req.body.favor_contra)
        ? req.body.favor_contra
        : undefined;

    // Solo se actualiza el campo si realmente vino en ESTE request: el
    // formulario de edición completo manda todos los campos, pero otros
    // flujos (ej. subir solo el video real, o solo la pizarra) mandan
    // nada más que eso — sin este chequeo, ese PUT parcial pisaba con
    // NULL el resto de los datos ya cargados (título, texto, etc.).
    const campos = [];
    const valores = [];
    const agregar = (columna, valor) => {
      campos.push(`${columna} = ?`);
      valores.push(valor);
    };

    if (req.body.titulo !== undefined) agregar("titulo", req.body.titulo || null);
    if (req.body.fecha !== undefined) agregar("fecha", req.body.fecha || null);
    if (req.body.descripcion !== undefined) agregar("descripcion", req.body.descripcion || null);
    if (req.body.contenido_json !== undefined) {
      agregar(
        "contenido_json",
        typeof req.body.contenido_json === "string" ? req.body.contenido_json : JSON.stringify(req.body.contenido_json)
      );
    }
    if (req.body.cantidad_jugadores !== undefined) agregar("cantidad_jugadores", req.body.cantidad_jugadores || null);
    if (req.body.duracion_minutos !== undefined) agregar("duracion_minutos", req.body.duracion_minutos || null);
    if (favorContra !== undefined) agregar("favor_contra", favorContra);

    if (campos.length > 0) {
      await db.query(`UPDATE ejercicios_tacticos SET ${campos.join(", ")} WHERE id = ?`, [...valores, id]);
    }

    // Video real: reemplaza al anterior si se sube uno nuevo (archivo o
    // link), igual criterio mutuamente-excluyente-por-reemplazo que la
    // pizarra.
    const archivoVideo = (req.files?.video || [])[0];
    const urlVideoNueva = req.body.url_video;
    if (archivoVideo) {
      if (ejercicios[0].video_tipo === "archivo" && ejercicios[0].video_url) eliminarArchivo(ejercicios[0].video_url);
      const url = await guardarArchivoDesdeRuta(archivoVideo.path, "ejercicios-tacticos", archivoVideo.originalname);
      await db.query(
        "UPDATE ejercicios_tacticos SET video_tipo = 'archivo', video_url = ?, video_nombre_original = ? WHERE id = ?",
        [url, archivoVideo.originalname, id]
      );
    } else if (urlVideoNueva !== undefined && urlVideoNueva.trim()) {
      if (ejercicios[0].video_tipo === "archivo" && ejercicios[0].video_url) eliminarArchivo(ejercicios[0].video_url);
      await db.query(
        "UPDATE ejercicios_tacticos SET video_tipo = 'link', video_url = ?, video_nombre_original = NULL WHERE id = ?",
        [urlVideoNueva.trim(), id]
      );
    }

    const archivoPizarra = (req.files?.pizarra_archivo || [])[0];

    // Dibujo y archivo son mutuamente excluyentes: al cambiar de modo se
    // borra lo que había del otro.
    if (archivoPizarra) {
      if (ejercicios[0].pizarra_archivo_url) eliminarArchivo(ejercicios[0].pizarra_archivo_url);
      const url = await guardarArchivoDesdeRuta(archivoPizarra.path, "pizarras", archivoPizarra.originalname);
      await db.query(
        `UPDATE ejercicios_tacticos
         SET pizarra_modo = 'archivo', pizarra_archivo_url = ?, pizarra_archivo_tipo = ?,
             pizarra_archivo_nombre_original = ?, dibujo_json = NULL, dibujo_thumbnail = NULL
         WHERE id = ?`,
        [url, tipoDeArchivoPizarra(archivoPizarra.mimetype), archivoPizarra.originalname, id]
      );
    } else if (dibujo_json !== undefined) {
      if (ejercicios[0].pizarra_archivo_url) eliminarArchivo(ejercicios[0].pizarra_archivo_url);
      const asignacionThumbnail = dibujo_thumbnail !== undefined ? ", dibujo_thumbnail = ?" : "";
      // dibujo_json ya llega como string JSON (lo manda así el frontend) — si
      // se vuelve a stringificar acá queda doble-encodeado y, al leerlo
      // después con un solo JSON.parse, da un string en vez del objeto de la
      // escena (la pizarra se ve en blanco). Mismo criterio que ya usa
      // correctamente ejerciciosController.js actualizarEjercicio.
      const valoresPizarra = [typeof dibujo_json === "string" ? dibujo_json : JSON.stringify(dibujo_json)];
      if (dibujo_thumbnail !== undefined) valoresPizarra.push(dibujo_thumbnail);
      await db.query(
        `UPDATE ejercicios_tacticos
         SET pizarra_modo = 'dibujo', dibujo_json = ?, pizarra_archivo_url = NULL,
             pizarra_archivo_tipo = NULL, pizarra_archivo_nombre_original = NULL${asignacionThumbnail}
         WHERE id = ?`,
        [...valoresPizarra, id]
      );
    }

    res.json({ message: "Ejercicio táctico actualizado correctamente" });
  } catch (error) {
    res.status(500).json({ message: "Error al actualizar el ejercicio táctico", error: error.message });
  }
};

// Duplica un ejercicio táctico: copia la categorización, el contenido
// estructurado y la pizarra dibujada (dibujo_json, si la tiene). No copia
// video real / pizarra subida como archivo / animación generada — son
// archivos físicos y, si se copiara solo la referencia, borrar el
// ejercicio original (que sí borra el archivo) rompería la copia. El
// usuario puede volver a cargarlos en la copia si corresponde.
const duplicarEjercicioTactico = async (req, res) => {
  try {
    const { id } = req.params;
    const creadoPor = req.usuario.id;

    const [ejercicios] = await db.query(
      `SELECT categoria, subcategoria, titulo, fecha, descripcion, contenido_json, cantidad_jugadores,
              duracion_minutos, dibujo_json, dibujo_thumbnail, pizarra_modo
       FROM ejercicios_tacticos WHERE id = ?`,
      [id]
    );
    if (ejercicios.length === 0) {
      return res.status(404).json({ message: "Ejercicio táctico no encontrado" });
    }
    const origen = ejercicios[0];
    const dibujoCopiado = origen.pizarra_modo === "dibujo" ? origen.dibujo_json : null;
    const miniaturaCopiada = origen.pizarra_modo === "dibujo" ? origen.dibujo_thumbnail : null;
    // mysql2 devuelve la columna JSON `contenido_json` ya parseada como
    // objeto (a diferencia de `dibujo_json`, que es LONGTEXT y llega como
    // string) — hay que volver a serializarla para reinsertarla.
    const contenidoCopiado = origen.contenido_json != null ? JSON.stringify(origen.contenido_json) : null;

    const [result] = await db.query(
      `INSERT INTO ejercicios_tacticos
       (categoria, subcategoria, titulo, fecha, descripcion, contenido_json, cantidad_jugadores, duracion_minutos,
        dibujo_json, dibujo_thumbnail, pizarra_modo, creado_por)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        origen.categoria,
        origen.subcategoria,
        `${origen.titulo} (copia)`,
        origen.fecha,
        origen.descripcion,
        contenidoCopiado,
        origen.cantidad_jugadores,
        origen.duracion_minutos,
        dibujoCopiado,
        miniaturaCopiada,
        dibujoCopiado ? "dibujo" : null,
        creadoPor,
      ]
    );

    res.status(201).json({ message: "Ejercicio duplicado correctamente", id: result.insertId });
  } catch (error) {
    res.status(500).json({ message: "Error al duplicar el ejercicio táctico", error: error.message });
  }
};

const eliminarEjercicioTactico = async (req, res) => {
  try {
    const { id } = req.params;

    const [ejercicios] = await db.query(
      "SELECT video_tipo, video_url, pizarra_archivo_url FROM ejercicios_tacticos WHERE id = ?",
      [id]
    );
    if (ejercicios.length === 0) {
      return res.status(404).json({ message: "Ejercicio táctico no encontrado" });
    }

    await db.query("DELETE FROM ejercicios_tacticos WHERE id = ?", [id]);

    if (ejercicios[0].video_tipo === "archivo") {
      eliminarArchivo(ejercicios[0].video_url);
    }
    if (ejercicios[0].pizarra_archivo_url) {
      eliminarArchivo(ejercicios[0].pizarra_archivo_url);
    }

    res.json({ message: "Ejercicio táctico eliminado correctamente" });
  } catch (error) {
    res.status(500).json({ message: "Error al eliminar el ejercicio táctico", error: error.message });
  }
};

const obtenerArchivoVideo = async (req, res) => {
  try {
    const { id } = req.params;

    const [ejercicios] = await db.query(
      "SELECT video_tipo, video_url FROM ejercicios_tacticos WHERE id = ?",
      [id]
    );
    if (ejercicios.length === 0 || ejercicios[0].video_tipo !== "archivo") {
      return res.status(404).json({ message: "Archivo no encontrado" });
    }

    await servirArchivo(req, res, ejercicios[0].video_url);
  } catch (error) {
    res.status(500).json({ message: "Error al obtener el archivo", error: error.message });
  }
};

// Guarda el video de animación generado por la pizarra táctica (grabado en
// el navegador a partir de la secuencia de escenas). Regenerar reemplaza
// al anterior en vez de acumular.
const guardarAnimacionEjercicioTactico = async (req, res) => {
  try {
    const { id } = req.params;
    const archivo = req.file;
    if (!archivo) {
      return res.status(400).json({ message: "Falta el archivo de animación" });
    }

    const [ejercicios] = await db.query("SELECT animacion_video_url FROM ejercicios_tacticos WHERE id = ?", [id]);
    if (ejercicios.length === 0) {
      return res.status(404).json({ message: "Ejercicio táctico no encontrado" });
    }

    if (ejercicios[0].animacion_video_url) eliminarArchivo(ejercicios[0].animacion_video_url);

    const url = await guardarArchivoDesdeRuta(archivo.path, "ejercicios-tacticos", archivo.originalname);
    await db.query("UPDATE ejercicios_tacticos SET animacion_video_url = ? WHERE id = ?", [url, id]);

    res.status(201).json({ message: "Animación guardada correctamente" });
  } catch (error) {
    res.status(500).json({ message: "Error al guardar la animación", error: error.message });
  }
};

// Sirve el video de la animación generada.
const obtenerArchivoAnimacion = async (req, res) => {
  try {
    const { id } = req.params;

    const [ejercicios] = await db.query("SELECT animacion_video_url FROM ejercicios_tacticos WHERE id = ?", [id]);
    if (ejercicios.length === 0 || !ejercicios[0].animacion_video_url) {
      return res.status(404).json({ message: "Archivo no encontrado" });
    }

    await servirArchivo(req, res, ejercicios[0].animacion_video_url);
  } catch (error) {
    res.status(500).json({ message: "Error al obtener el archivo", error: error.message });
  }
};

// Sirve la pizarra táctica cuando se cargó como imagen/video en vez de dibujada.
const obtenerArchivoPizarra = async (req, res) => {
  try {
    const { id } = req.params;

    const [ejercicios] = await db.query(
      "SELECT pizarra_archivo_url FROM ejercicios_tacticos WHERE id = ?",
      [id]
    );
    if (ejercicios.length === 0 || !ejercicios[0].pizarra_archivo_url) {
      return res.status(404).json({ message: "Archivo no encontrado" });
    }

    await servirArchivo(req, res, ejercicios[0].pizarra_archivo_url);
  } catch (error) {
    res.status(500).json({ message: "Error al obtener el archivo", error: error.message });
  }
};

module.exports = {
  listarCategorias,
  crearEjercicioTactico,
  listarEjerciciosTacticos,
  obtenerEjercicioTactico,
  actualizarEjercicioTactico,
  duplicarEjercicioTactico,
  eliminarEjercicioTactico,
  obtenerArchivoVideo,
  guardarAnimacionEjercicioTactico,
  obtenerArchivoAnimacion,
  obtenerArchivoPizarra,
};
