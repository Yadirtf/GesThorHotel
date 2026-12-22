/**
 * Vende noches directo en la base, como superusuario, con la reserva y la política que necesita (#80): empresa,
 * habitación, entrada y salida. Devuelve el id de la estadía y el de la reserva. El número al azar, lejos de los que
 * asigna la API, deja sembrar a la vez.
 */
export const SEMBRAR_ESTADIA = `
  WITH h AS (SELECT * FROM public.habitaciones WHERE empresa_id = $1 AND id = $2),
  p AS (
    INSERT INTO public.politicas_sede (empresa_id, sede_id, numero, hora_entrada, hora_salida, recibe_ninos, recibe_mascotas)
    SELECT empresa_id, sede_id, 1, '15:00', '12:00', true, false FROM h ON CONFLICT DO NOTHING),
  r AS (
    INSERT INTO public.reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
    SELECT empresa_id, sede_id, gen_random_uuid(), 1000000 + floor(random() * 1e9)::int, tipo_id, 1, 1 FROM h
    RETURNING *)
  INSERT INTO public.estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
  SELECT empresa_id, sede_id, gen_random_uuid(), $2, $3, $4, id FROM r
  RETURNING id, reserva_id AS "reservaId"`;
