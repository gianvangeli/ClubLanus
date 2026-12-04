-- Temporadas (ciclos anuales, ej. "2026", "2027"): hoy no existe ningún
-- concepto de período en la base. Esta migración solo crea la estructura
-- (tablas/columnas); el llenado de datos para los registros ya existentes
-- (y el carry-forward del plantel a la temporada nueva) lo hace
-- backend/scripts/migrar-temporada-2026-2027.js, porque necesita iterar
-- fila por fila, no es un simple ALTER.

CREATE TABLE temporadas (
  id INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(50) NOT NULL,
  activa BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla puente: en qué temporada(s) estuvo activo cada jugador. La ficha
-- del jugador (tabla `jugadores`) no se toca — sigue siendo una fila por
-- persona para siempre, con todo su historial intacto.
CREATE TABLE jugador_temporada (
  id INT NOT NULL AUTO_INCREMENT,
  jugador_id INT NOT NULL,
  temporada_id INT NOT NULL,
  creado_en TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY jugador_temporada_unico (jugador_id, temporada_id),
  KEY temporada_id (temporada_id),
  CONSTRAINT jugador_temporada_jugador_fk FOREIGN KEY (jugador_id) REFERENCES jugadores (id) ON DELETE CASCADE,
  CONSTRAINT jugador_temporada_temporada_fk FOREIGN KEY (temporada_id) REFERENCES temporadas (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Se agregan nullable (no NOT NULL): el script de datos completa los
-- registros ya existentes antes de que el código empiece a exigirlos; así
-- el ALTER no falla por filas viejas sin valor todavía.
ALTER TABLE entrenamientos ADD COLUMN temporada_id INT NULL AFTER fecha;
ALTER TABLE entrenamientos ADD CONSTRAINT entrenamientos_temporada_fk FOREIGN KEY (temporada_id) REFERENCES temporadas (id);

ALTER TABLE ejercicios_tacticos ADD COLUMN temporada_id INT NULL AFTER categoria;
ALTER TABLE ejercicios_tacticos ADD CONSTRAINT ejercicios_tacticos_temporada_fk FOREIGN KEY (temporada_id) REFERENCES temporadas (id);

ALTER TABLE estadisticas_partido ADD COLUMN temporada_id INT NULL AFTER fecha;
ALTER TABLE estadisticas_partido ADD CONSTRAINT estadisticas_partido_temporada_fk FOREIGN KEY (temporada_id) REFERENCES temporadas (id);

ALTER TABLE microciclos ADD COLUMN temporada_id INT NULL AFTER fecha_fin;
ALTER TABLE microciclos ADD CONSTRAINT microciclos_temporada_fk FOREIGN KEY (temporada_id) REFERENCES temporadas (id);
