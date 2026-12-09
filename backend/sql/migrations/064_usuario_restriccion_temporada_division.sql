-- Cuenta de cuerpo técnico restringida a una sola Temporada/División (ej.
-- un entrenador que solo debe ver Reserva 2026): nullable, default NULL
-- (= sin restricción, comportamiento actual intacto para todo el cuerpo
-- técnico ya existente). Ver verificarToken en authMiddleware.js, que
-- fuerza req.query/req.body.temporada_id y division_id a estos valores en
-- cada request cuando están seteados, pisando lo que mande el cliente.
ALTER TABLE usuarios
  ADD COLUMN temporada_id INT NULL AFTER rol,
  ADD COLUMN division_id INT NULL AFTER temporada_id,
  ADD CONSTRAINT usuarios_temporada_fk FOREIGN KEY (temporada_id) REFERENCES temporadas (id),
  ADD CONSTRAINT usuarios_division_fk FOREIGN KEY (division_id) REFERENCES divisiones (id);
