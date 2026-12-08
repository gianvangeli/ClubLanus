const express = require("express");
const cors = require("cors");
require("dotenv").config({ quiet: true });

const authRoutes = require("./routes/authRoutes");
const bibliotecaRoutes = require("./routes/bibliotecaRoutes");
const jugadoresRoutes = require("./routes/jugadoresRoutes");
const entrenamientosRoutes = require("./routes/entrenamientosRoutes");
const ejerciciosRoutes = require("./routes/ejerciciosRoutes");
const ejerciciosTacticosRoutes = require("./routes/ejerciciosTacticosRoutes");
const pizarraJugadasRoutes = require("./routes/pizarraJugadasRoutes");
const lesionesRoutes = require("./routes/lesionesRoutes");
const psicologiaRoutes = require("./routes/psicologiaRoutes");
const objetivosNutricionalesRoutes = require("./routes/objetivosNutricionalesRoutes");
const generalRoutes = require("./routes/generalRoutes");
const calendarioRoutes = require("./routes/calendarioRoutes");
const notificacionesRoutes = require("./routes/notificacionesRoutes");
const estadisticasPartidoRoutes = require("./routes/estadisticasPartidoRoutes");
const temporadasRoutes = require("./routes/temporadasRoutes");
const divisionesRoutes = require("./routes/divisionesRoutes");
const app = express();

app.use(cors());
// Límite por defecto de express.json() es 100kb — no alcanza para
// /pizarra-jugadas, que manda dibujo_json + miniatura (PNG en base64) como
// JSON plano. 5MB iguala el límite de campo que ya usa uploadPizarraMiddleware
// para el mismo tipo de dato cuando viaja como multipart.
app.use(express.json({ limit: "5mb" }));
app.use("/api/auth", authRoutes);
app.use("/api/biblioteca", bibliotecaRoutes);
app.use("/api/jugadores", jugadoresRoutes);
app.use("/api/entrenamientos", entrenamientosRoutes);
app.use("/api/ejercicios", ejerciciosRoutes);
app.use("/api/ejercicios-tacticos", ejerciciosTacticosRoutes);
app.use("/api/pizarra-jugadas", pizarraJugadasRoutes);
app.use("/api/lesiones", lesionesRoutes);
app.use("/api/psicologia", psicologiaRoutes);
app.use("/api/objetivos-nutricionales", objetivosNutricionalesRoutes);
app.use("/api/general", generalRoutes);
app.use("/api/calendario", calendarioRoutes);
app.use("/api/notificaciones", notificacionesRoutes);
app.use("/api/estadisticas-partido", estadisticasPartidoRoutes);
app.use("/api/temporadas", temporadasRoutes);
app.use("/api/divisiones", divisionesRoutes);

app.get("/", (req, res) => {
  res.json({ message: "Backend funcionando correctamente" });
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Servidor corriendo en puerto ${PORT}`);
});

const db = require("./config/db");

app.get("/test-db", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT 1 + 1 AS resultado");

    res.json({
      message: "Conexión a MySQL correcta",
      resultado: rows[0].resultado,
    });
  } catch (error) {
    res.status(500).json({
      message: "Error conectando a MySQL",
      error: error.message,
    });
  }
});

// Errores de subida de archivos (multer): tamaño excedido, tipo inválido, etc.
app.use((err, req, res, next) => {
  if (err) {
    return res.status(400).json({ message: err.message || "Error al procesar el archivo" });
  }
  next();
});

