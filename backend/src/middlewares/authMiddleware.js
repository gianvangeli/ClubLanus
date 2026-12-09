const jwt = require("jsonwebtoken");

const verificarToken = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    // El <video> del navegador no puede mandar headers custom, así que para
    // la reproducción de archivos también se acepta el token por query string.
    const token = authHeader ? authHeader.split(" ")[1] : req.query.token;

    if (!token) {
      return res.status(401).json({ message: "Token no enviado" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    req.usuario = decoded;

    // Cuenta restringida a una sola Temporada/División (ver migración 064):
    // se fuerza acá, en el único lugar por el que pasan las ~6 rutas que
    // filtran por temporada_id/division_id, pisando lo que mande el
    // cliente — así da lo mismo qué selector tenga puesto el frontend o
    // qué mande alguien llamando a la API directo, la cuenta nunca ve ni
    // escribe fuera de lo que tiene asignado.
    if (decoded.temporada_id) {
      req.query.temporada_id = decoded.temporada_id;
      if (req.body && typeof req.body === "object") req.body.temporada_id = decoded.temporada_id;
    }
    if (decoded.division_id) {
      req.query.division_id = decoded.division_id;
      if (req.body && typeof req.body === "object") req.body.division_id = decoded.division_id;
    }

    next();
  } catch (error) {
    return res.status(401).json({
      message: "Token inválido o expirado",
      error: error.message,
    });
  }
};

const autorizarRoles = (...rolesPermitidos) => {
  return (req, res, next) => {
    if (!rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({
        message: "No tenés permisos para realizar esta acción",
      });
    }

    next();
  };
};

module.exports = {
  verificarToken,
  autorizarRoles,
};