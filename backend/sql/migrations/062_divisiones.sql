-- Divisiones (Reserva, 4ta..9na): segunda dimensión de separación,
-- ortogonal a temporadas (ver 061_temporadas.sql) — un jugador/sesión/
-- ejercicio/partido/semana ahora se identifica por división + temporada
-- combinadas. A diferencia de temporadas, la lista es fija (no se "abren"
-- divisiones nuevas con el tiempo) y no hay concepto de "la que cierra un
-- ciclo": todas están vigentes a la vez, `predeterminada` solo define cuál
-- se muestra primero en el selector (Reserva).
--
-- Solo crea estructura; el llenado de datos (las 7 filas de divisiones +
-- vincular todo lo ya cargado a "Reserva") lo hace
-- backend/scripts/migrar-divisiones.js (o el SQL equivalente si hace
-- falta correrlo a mano en DBeaver).

CREATE TABLE divisiones (
  id INT NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(20) NOT NULL,
  orden INT NOT NULL,
  predeterminada BOOLEAN NOT NULL DEFAULT FALSE,
  creado_en TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY nombre (nombre)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Tabla puente: en qué división(es) estuvo/está un jugador a lo largo de
-- su carrera en el club. La ficha del jugador no se toca — sigue siendo
-- una fila por persona para siempre, igual criterio que jugador_temporada.
CREATE TABLE jugador_division (
  id INT NOT NULL AUTO_INCREMENT,
  jugador_id INT NOT NULL,
  division_id INT NOT NULL,
  creado_en TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY jugador_division_unico (jugador_id, division_id),
  KEY division_id (division_id),
  CONSTRAINT jugador_division_jugador_fk FOREIGN KEY (jugador_id) REFERENCES jugadores (id) ON DELETE CASCADE,
  CONSTRAINT jugador_division_division_fk FOREIGN KEY (division_id) REFERENCES divisiones (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Nullable (no NOT NULL): el script/SQL de datos completa los registros ya
-- existentes antes de que el código empiece a exigirlos.
ALTER TABLE entrenamientos ADD COLUMN division_id INT NULL AFTER temporada_id;
ALTER TABLE entrenamientos ADD CONSTRAINT entrenamientos_division_fk FOREIGN KEY (division_id) REFERENCES divisiones (id);

ALTER TABLE ejercicios_tacticos ADD COLUMN division_id INT NULL AFTER temporada_id;
ALTER TABLE ejercicios_tacticos ADD CONSTRAINT ejercicios_tacticos_division_fk FOREIGN KEY (division_id) REFERENCES divisiones (id);

ALTER TABLE estadisticas_partido ADD COLUMN division_id INT NULL AFTER temporada_id;
ALTER TABLE estadisticas_partido ADD CONSTRAINT estadisticas_partido_division_fk FOREIGN KEY (division_id) REFERENCES divisiones (id);

ALTER TABLE microciclos ADD COLUMN division_id INT NULL AFTER temporada_id;
ALTER TABLE microciclos ADD CONSTRAINT microciclos_division_fk FOREIGN KEY (division_id) REFERENCES divisiones (id);
