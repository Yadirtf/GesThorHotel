-- Endurecimientos de invitaciones (#170).
--   1. ver_invitacion y aceptar_invitacion fijan la empresa del token en el contexto. Con SET en la
--      definición, PostgreSQL guarda el valor que traía la transacción y lo devuelve al salir: ni heredan un
--      contexto ajeno al entrar ni lo dejan en '' al volver.
--   2. plataforma.purgar_invitaciones: 30 días después de vencer, una invitación sin aceptar se anula y su
--      usuario reservado (nombre.sede) queda libre. Hasta entonces la app la muestra como «Venció» para
--      generar un enlace nuevo; después solo ocupaba el tope de 50 pendientes.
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
-- borra al anular), así que se recorre por el enlace, que no tiene RLS, y se entra a cada empresa con su
-- contexto. Sin evento en el outbox: no hay persona ni sede que lo firme; la fila queda como anulada.
CREATE OR REPLACE FUNCTION plataforma.purgar_invitaciones(p_lote integer)
  RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog SET app.empresa_id = ''
  AS $$
DECLARE
  t record;
  n integer := 0;
BEGIN
  IF p_lote IS NULL OR p_lote < 1 OR p_lote > 10000 THEN
    RAISE EXCEPTION 'purgar_invitaciones: lote fuera de rango' USING ERRCODE = '22023';
  END IF;
  FOR t IN
    SELECT tk.invitacion_id, tk.empresa_id FROM plataforma.tokens_invitacion tk
     WHERE tk.usado_en IS NULL AND tk.vence_en < now() - interval '30 days'
     ORDER BY tk.vence_en LIMIT p_lote FOR UPDATE SKIP LOCKED
  LOOP
    PERFORM set_config('app.empresa_id', t.empresa_id::text, true);
    UPDATE public.invitaciones i SET estado = 'anulada'
     WHERE i.empresa_id = t.empresa_id AND i.id = t.invitacion_id AND i.estado = 'pendiente';
    PERFORM plataforma.retirar_invitacion(t.invitacion_id);
    n := n + 1;
  END LOOP;
  RETURN n;
END
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.purgar_invitaciones(integer) OWNER TO gesthor_identidad;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.purgar_invitaciones(integer) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.purgar_invitaciones(integer) TO gesthor_sesion;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
