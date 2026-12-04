const express = require("express");
const router = express.Router();

const {
  previsualizarEstadisticasPartido,
  confirmarEstadisticasPartido,
  listarEstadisticasPartido,
  obtenerEstadisticasPartido,
  obtenerArchivoEstadisticasPartido,
  eliminarEstadisticasPartido,
} = require("../controllers/estadisticasPartidoController");

const { verificarToken, autorizarRoles } = require("../middlewares/authMiddleware");
const uploadDatos = require("../middlewares/uploadDatosMiddleware");

const CUERPO_TECNICO = ["admin", "entrenador", "preparador_fisico"];

// Permiso independiente del rol (ver migración 060 y authController.js):
// un usuario de cuerpo técnico puede tener acceso a todo lo demás pero no
// a Estadísticas de partido — req.usuario sale del JWT (verificarToken),
// que ya trae este campo desde el login.
const requiereVerEstadisticas = (req, res, next) => {
  if (req.usuario.ve_estadisticas === false) {
    return res.status(403).json({ message: "No tenés permiso para ver Estadísticas de partido" });
  }
  next();
};

// Analiza el PDF del informe de partido con IA y devuelve un preview (no
// guarda nada, ver confirmarEstadisticasPartido).
router.post(
  "/analizar-pdf",
  verificarToken,
  autorizarRoles(...CUERPO_TECNICO),
  requiereVerEstadisticas,
  uploadDatos.single("archivo"),
  previsualizarEstadisticasPartido
);

// Guarda el partido ya revisado/confirmado por el cuerpo técnico.
router.post(
  "/",
  verificarToken,
  autorizarRoles(...CUERPO_TECNICO),
  requiereVerEstadisticas,
  uploadDatos.single("archivo"),
  confirmarEstadisticasPartido
);

router.get("/", verificarToken, autorizarRoles(...CUERPO_TECNICO), requiereVerEstadisticas, listarEstadisticasPartido);

router.get("/:id", verificarToken, autorizarRoles(...CUERPO_TECNICO), requiereVerEstadisticas, obtenerEstadisticasPartido);

// Token también aceptado por query string (ver verificarToken) para poder
// abrir el PDF en una pestaña nueva con un simple link.
router.get("/:id/archivo", verificarToken, obtenerArchivoEstadisticasPartido);

router.delete("/:id", verificarToken, autorizarRoles(...CUERPO_TECNICO), requiereVerEstadisticas, eliminarEstadisticasPartido);

module.exports = router;
