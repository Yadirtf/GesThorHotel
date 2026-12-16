-- Endurecimientos de invitaciones (#170).
--   1. ver_invitacion y aceptar_invitacion fijan la empresa del token en el contexto. Con SET en la
--      definición, PostgreSQL guarda el valor que traía la transacción y lo devuelve al salir: ni heredan un
--      contexto ajeno al entrar ni lo dejan en '' al volver. Una prueba revisa que el SET siga ahí.
--   2. plataforma.purgar_invitaciones: retira las invitaciones sin aceptar vencidas antes de la fecha que da
--      el dominio de empresas (30 días después de vencer, RETENCION_VENCIDA_MS) y libera su usuario. Hasta
--      entonces la app la muestra como «Venció» y avisa cuándo se retira.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
ALTER FUNCTION plataforma.ver_invitacion(bytea)
  SET app.empresa_id = '';
--> statement-breakpoint
ALTER FUNCTION plataforma.aceptar_invitacion(bytea, uuid, text, text, uuid)
  SET app.empresa_id = '' SET app.usuario_id = '' SET app.sede_id = '';
--> statement-breakpoint
-- La purga recorre los enlaces sin usar por fecha de vencimiento.
CREATE INDEX IF NOT EXISTS tokens_invitacion_por_vencimiento ON plataforma.tokens_invitacion (vence_en)
  WHERE usado_en IS NULL;
--> statement-breakpoint
-- Toda invitación pendiente tiene su enlace (emitir_token_invitacion lo reemplaza, retirar_invitacion lo
-- borra al anular): se recorren los enlaces, que no tienen RLS, y se entra a cada empresa con su contexto.
-- Orden de bloqueos igual al de anular, reenviar y aceptar (invitación y después enlace): la invitación se
-- toma con SKIP LOCKED y se vuelve a comprobar su vencimiento, porque un reenvío recién confirmado pudo
-- renovarla. Lo ocupado se salta y queda para la vuelta siguiente; nunca espera ni choca.
-- El evento lo firma el sistema (usuario 00000000-0000-0000-0000-000000000000, ADR-0013) en la primera sede
-- de la invitación. Defensa en profundidad: la fecha no puede ser más reciente que 30 días atrás, así una
-- inyección en gesthor_app no retira invitaciones que aún se pueden renovar.
CREATE OR REPLACE FUNCTION plataforma.purgar_invitaciones(p_vencidas_antes timestamptz, p_lote integer)
  RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  SET app.empresa_id = '' SET app.usuario_id = '' SET app.sede_id = ''
  AS $$
DECLARE
  t record;
  inv record;
  n integer := 0;
BEGIN
  IF p_lote IS NULL OR p_lote < 1 OR p_lote > 10000 THEN
    RAISE EXCEPTION 'purgar_invitaciones: lote fuera de rango' USING ERRCODE = '22023';
  END IF;
  IF p_vencidas_antes IS NULL OR p_vencidas_antes > now() - interval '30 days' THEN
    RAISE EXCEPTION 'purgar_invitaciones: fecha demasiado reciente' USING ERRCODE = '22023';
  END IF;
  PERFORM set_config('app.usuario_id', '00000000-0000-0000-0000-000000000000', true);
  FOR t IN
    SELECT tk.invitacion_id, tk.empresa_id FROM plataforma.tokens_invitacion tk
     WHERE tk.usado_en IS NULL AND tk.vence_en < p_vencidas_antes
     ORDER BY tk.vence_en LIMIT p_lote
  LOOP
    PERFORM set_config('app.empresa_id', t.empresa_id::text, true);
    SELECT i.id, i.roles -> 0 ->> 'sedeId' AS sede INTO inv FROM public.invitaciones i
     WHERE i.empresa_id = t.empresa_id AND i.id = t.invitacion_id AND i.estado = 'pendiente'
       AND i.vence_en < p_vencidas_antes
       FOR UPDATE SKIP LOCKED;
    CONTINUE WHEN NOT FOUND;
    UPDATE public.invitaciones i SET estado = 'anulada'
     WHERE i.empresa_id = t.empresa_id AND i.id = t.invitacion_id;
    PERFORM plataforma.retirar_invitacion(t.invitacion_id);
    PERFORM set_config('app.sede_id', inv.sede, true);
    INSERT INTO plataforma.outbox (tipo, version, carga, ocurrido_en)
      VALUES ('empresas.invitacion-anulada', 1,
              jsonb_build_object('invitacionId', inv.id, 'motivo', 'vencida'), now());
    n := n + 1;
  END LOOP;
  -- Los enlaces ya usados no sirven para nada pasado el mismo plazo: se borran en el mismo lote.
  DELETE FROM plataforma.tokens_invitacion WHERE hash IN (
    SELECT tk.hash FROM plataforma.tokens_invitacion tk
     WHERE tk.usado_en < p_vencidas_antes LIMIT p_lote FOR UPDATE SKIP LOCKED);
  RETURN n;
END
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.purgar_invitaciones(timestamptz, integer) OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.purgar_invitaciones(timestamptz, integer) FROM PUBLIC;
--> statement-breakpoint
-- La ejecuta el módulo de empresas con su conexión (gesthor_app), dueño de la regla de los 30 días.
GRANT EXECUTE ON FUNCTION plataforma.purgar_invitaciones(timestamptz, integer) TO gesthor_app;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
