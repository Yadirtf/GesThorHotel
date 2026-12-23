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

/**
 * Corre estadías a otras noches, directo en la base y como superusuario, como si el tiempo hubiera pasado (#85): la API
 * usa el reloj de verdad. Cada noche nueva toma el menor precio que ya tenía la reserva, porque la base exige que cada
 * noche ocupada tenga el suyo. La base tampoco deja reescribir lo que ya pasó: aquí se apagan sus disparadores solo
 * mientras dura la sentencia. `$2` y `$3` son la entrada y la salida.
 */
export const correrEstadias = (campo: 'empresa_id' | 'sede_id' | 'reserva_id'): string => `
  WITH sin_disparadores AS MATERIALIZED (
    SELECT set_config('session_replication_role', 'replica', true) AS rol),
  corridas AS (
    UPDATE public.estadias SET entrada = $2, salida = $3
     WHERE ${campo} = $1 AND (SELECT rol FROM sin_disparadores) = 'replica'
    RETURNING empresa_id, sede_id, reserva_id, entrada, salida),
  sobran AS (
    DELETE FROM public.noches_reserva n USING corridas c
     WHERE (n.empresa_id, n.sede_id, n.reserva_id) = (c.empresa_id, c.sede_id, c.reserva_id)
       AND (n.fecha < c.entrada OR n.fecha >= c.salida))
  INSERT INTO public.noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
  SELECT c.empresa_id, c.sede_id, c.reserva_id, dia::date,
         coalesce((SELECT min(precio) FROM public.noches_reserva n
                    WHERE (n.empresa_id, n.sede_id, n.reserva_id) = (c.empresa_id, c.sede_id, c.reserva_id)), 100000)
    FROM corridas c, generate_series(c.entrada, c.salida - 1, '1 day') AS dia
  ON CONFLICT DO NOTHING`;
