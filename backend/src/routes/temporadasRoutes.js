const express = require("express");
const router = express.Router();

const { listarTemporadas, crearTemporada } = require("../controllers/temporadasController");
const { verificarToken, autorizarRoles } = require("../middlewares/authMiddleware");

const CUERPO_TECNICO = ["admin", "entrenador", "preparador_fisico"];

router.get("/", verificarToken, autorizarRoles(...CUERPO_TECNICO), listarTemporadas);
// Solo admin: crear una temporada nueva pasa a ser la activa para todos.
router.post("/", verificarToken, autorizarRoles("admin"), crearTemporada);

module.exports = router;
