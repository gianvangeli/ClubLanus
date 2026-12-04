-- Permiso independiente del rol: hoy admin/entrenador/preparador_fisico
-- tienen exactamente los mismos accesos en toda la app (ver
-- autorizarRoles(...CUERPO_TECNICO) en cada ruta). Para poder dar de alta
-- cuerpo técnico "con acceso a todo menos Estadísticas" hace falta un
-- permiso aparte del rol. Default TRUE para no sacarle acceso a ningún
-- usuario ya existente.
ALTER TABLE usuarios
  ADD COLUMN ve_estadisticas BOOLEAN NOT NULL DEFAULT TRUE;
