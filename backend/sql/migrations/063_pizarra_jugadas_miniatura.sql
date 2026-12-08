-- Miniatura (PNG en base64) de cada jugada guardada, para poder mostrarla
-- como una imagen chica en la lista del panel "Jugadas guardadas" en vez
-- de solo el título — mismo patrón que dibujo_thumbnail en
-- ejercicios_tacticos (058_pizarra_dibujo_thumbnail.sql).
ALTER TABLE pizarra_jugadas
  ADD COLUMN miniatura LONGTEXT DEFAULT NULL AFTER dibujo_json;
