const express = require("express");
const router = express.Router();

const { listarDivisiones } = require("../controllers/divisionesController");
const { verificarToken, autorizarRoles } = require("../middlewares/authMiddleware");

const CUERPO_TECNICO = ["admin", "entrenador", "preparador_fisico"];

router.get("/", verificarToken, autorizarRoles(...CUERPO_TECNICO), listarDivisiones);

module.exports = router;
