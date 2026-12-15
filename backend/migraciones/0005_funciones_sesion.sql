-- Funciones de sesión (#59, ADR-0012). SECURITY DEFINER con dueño gesthor_identidad y search_path fijo.
-- Las que emiten o leen credenciales (leer_credencial, abrir_sesion, rotar_sesion, cerrar_sesion) solo las
-- ejecuta gesthor_sesion: la cuenta la elige la capa de sesión tras comprobar la contraseña en Node, y esa es
-- la frontera, no app.usuario_id. gesthor_app solo consulta la sesión del token (sesion_vigente, mi_cuenta).
CREATE OR REPLACE FUNCTION plataforma.leer_credencial(p_correo text)
  RETURNS TABLE (cuenta uuid, hash text, estado text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT c.id, c.hash, c.estado FROM plataforma.cuentas c WHERE c.correo = lower(btrim(p_correo));
$$;
--> statement-breakpoint
-- Abre la sesión del usuario del contexto en una empresa donde es miembro activo. Sin empresa elegida, sirve
-- si tiene una sola; con varias responde GT001 para que elija (las invitaciones de #61 lo harán posible).
CREATE OR REPLACE FUNCTION plataforma.abrir_sesion(
  p_cuenta uuid, p_empresa uuid, p_hash bytea, p_metodo text, p_ip text, p_agente text)
  RETURNS TABLE (sid uuid, empresa uuid)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_total integer;
  v_empresa uuid;
BEGIN
  IF p_cuenta IS DISTINCT FROM nullif(current_setting('app.usuario_id', true), '')::uuid THEN
    RAISE EXCEPTION 'abrir_sesion: solo para el usuario del contexto' USING ERRCODE = '42501';
  END IF;
  SELECT count(*), (array_agg(pe.empresa_id))[1] INTO v_total, v_empresa
    FROM plataforma.pertenencias pe JOIN plataforma.cuentas c ON c.id = pe.cuenta_id
   WHERE pe.cuenta_id = p_cuenta AND pe.activa AND c.estado <> 'suspendida'
     AND (p_empresa IS NULL OR pe.empresa_id = p_empresa);
  IF v_total = 0 THEN
    RAISE EXCEPTION 'abrir_sesion: sin empresa activa' USING ERRCODE = '42501';
  ELSIF v_total > 1 THEN
    RAISE EXCEPTION 'abrir_sesion: elige empresa' USING ERRCODE = 'GT001';
  END IF;
  RETURN QUERY INSERT INTO plataforma.sesiones AS s
      (cuenta_id, empresa_id, hash_refresh, metodo, vence_en, ip_aproximada, agente)
    VALUES (p_cuenta, v_empresa, p_hash, p_metodo, now() + interval '30 days', left(p_ip, 64),
            left(p_agente, 200))
    RETURNING s.id, s.empresa_id;
END
$$;
--> statement-breakpoint
-- Rota el refresh. 'rotada': devuelve la sesión. 'gracia': otra pestaña lo rotó hace menos de 30 s (la cookie
-- nueva ya está en el navegador; basta reintentar). 'reuso': uno ya usado fuera de la gracia, se revoca la
-- sesión entera. 'invalida': no existe, venció (12 h sin uso o 30 días), está revocada o la cuenta no entra.
CREATE OR REPLACE FUNCTION plataforma.rotar_sesion(p_hash bytea, p_nuevo bytea)
  RETURNS TABLE (resultado text, sid uuid, cuenta uuid, empresa uuid, metodo text)
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  s plataforma.sesiones%ROWTYPE;
  u plataforma.refresh_usados%ROWTYPE;
BEGIN
  SELECT * INTO s FROM plataforma.sesiones WHERE hash_refresh = p_hash FOR UPDATE;
  IF FOUND THEN
    IF s.revocada_en IS NOT NULL OR s.vence_en <= now() OR s.usada_en <= now() - interval '12 hours'
       OR NOT EXISTS (SELECT 1 FROM plataforma.pertenencias pe JOIN plataforma.cuentas c ON c.id = pe.cuenta_id
                       WHERE pe.cuenta_id = s.cuenta_id AND pe.empresa_id = s.empresa_id AND pe.activa
                         AND c.estado <> 'suspendida') THEN
      RETURN QUERY SELECT 'invalida'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::text;
      RETURN;
    END IF;
    INSERT INTO plataforma.refresh_usados (hash, sesion_id) VALUES (p_hash, s.id);
    UPDATE plataforma.sesiones SET hash_refresh = p_nuevo, usada_en = now() WHERE id = s.id;
    RETURN QUERY SELECT 'rotada'::text, s.id, s.cuenta_id, s.empresa_id, s.metodo;
    RETURN;
  END IF;
  SELECT * INTO u FROM plataforma.refresh_usados WHERE hash = p_hash;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'invalida'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::text;
  ELSIF u.usado_en > now() - interval '30 seconds' THEN
    RETURN QUERY SELECT 'gracia'::text, NULL::uuid, NULL::uuid, NULL::uuid, NULL::text;
  ELSE
    UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = 'reuso'
     WHERE id = u.sesion_id AND revocada_en IS NULL;
    RETURN QUERY SELECT 'reuso'::text, u.sesion_id, NULL::uuid, NULL::uuid, NULL::text;
  END IF;
END
$$;
--> statement-breakpoint
-- Cierra la sesión del refresh vigente, o del recién rotado si llega dentro de la gracia.
CREATE OR REPLACE FUNCTION plataforma.cerrar_sesion(p_hash bytea)
  RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  UPDATE plataforma.sesiones SET revocada_en = now(), motivo_revocacion = 'cierre'
   WHERE revocada_en IS NULL
     AND (hash_refresh = p_hash OR id = (SELECT u.sesion_id FROM plataforma.refresh_usados u
                                          WHERE u.hash = p_hash AND u.usado_en > now() - interval '30 seconds'));
$$;
--> statement-breakpoint
-- ¿Sigue viva la sesión del token, para la cuenta y la empresa del contexto? Se consulta en cada petición.
CREATE OR REPLACE FUNCTION plataforma.sesion_vigente(p_sid uuid)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT EXISTS (
    SELECT 1 FROM plataforma.sesiones s
      JOIN plataforma.pertenencias pe ON pe.cuenta_id = s.cuenta_id AND pe.empresa_id = s.empresa_id AND pe.activa
      JOIN plataforma.cuentas c ON c.id = s.cuenta_id AND c.estado <> 'suspendida'
     WHERE s.id = p_sid AND s.revocada_en IS NULL AND s.vence_en > now()
       AND s.cuenta_id = nullif(current_setting('app.usuario_id', true), '')::uuid
       AND s.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid);
$$;
--> statement-breakpoint
-- Nombre y correo del usuario del contexto, solo si es miembro activo de la empresa del contexto.
CREATE OR REPLACE FUNCTION plataforma.mi_cuenta()
  RETURNS TABLE (nombre text, correo text)
  LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT c.nombre, c.correo FROM plataforma.cuentas c
    JOIN plataforma.pertenencias pe ON pe.cuenta_id = c.id AND pe.activa
   WHERE c.id = nullif(current_setting('app.usuario_id', true), '')::uuid
     AND pe.empresa_id = nullif(current_setting('app.empresa_id', true), '')::uuid;
$$;
--> statement-breakpoint
-- Mantiene pertenencias.activa igual al estado del miembro (un empleado dado de baja deja de entrar).
CREATE OR REPLACE FUNCTION plataforma.sincronizar_pertenencia() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  UPDATE plataforma.pertenencias SET activa = (NEW.estado = 'activo')
   WHERE cuenta_id = NEW.cuenta_id AND empresa_id = NEW.empresa_id;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.leer_credencial(text),
  plataforma.abrir_sesion(uuid, uuid, bytea, text, text, text), plataforma.rotar_sesion(bytea, bytea),
  plataforma.cerrar_sesion(bytea), plataforma.sesion_vigente(uuid), plataforma.mi_cuenta(),
  plataforma.sincronizar_pertenencia() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.leer_credencial(text),
  plataforma.abrir_sesion(uuid, uuid, bytea, text, text, text), plataforma.rotar_sesion(bytea, bytea),
  plataforma.cerrar_sesion(bytea) TO gesthor_sesion;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.sesion_vigente(uuid), plataforma.mi_cuenta() TO gesthor_app;
--> statement-breakpoint
-- Mismo cambio de dueño que en 0003: membresía y CREATE temporales, quitados al final (lo verifican las pruebas).
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.leer_credencial(text) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.abrir_sesion(uuid, uuid, bytea, text, text, text) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.rotar_sesion(bytea, bytea) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.cerrar_sesion(bytea) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.sesion_vigente(uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.mi_cuenta() OWNER TO gesthor_identidad;
--> statement-breakpoint
ALTER FUNCTION plataforma.sincronizar_pertenencia() OWNER TO gesthor_identidad;
--> statement-breakpoint
DROP TRIGGER IF EXISTS sincronizar_pertenencia ON public.miembros;
--> statement-breakpoint
CREATE TRIGGER sincronizar_pertenencia AFTER UPDATE OF estado ON public.miembros
  FOR EACH ROW EXECUTE FUNCTION plataforma.sincronizar_pertenencia();
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad;
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
--> statement-breakpoint
