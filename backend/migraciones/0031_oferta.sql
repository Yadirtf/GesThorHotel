-- Planes y precios que el dueño del producto edita en su consola (#219, ADR-0020). Tablas de plataforma sin RLS: no
-- son de ningún hotel. gesthor_app solo las lee; escriben dos funciones de gesthor_oferta, que comprueban en cada
-- llamada que la sesión sea de un operador. Compatible con la API anterior: solo agrega.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'gesthor_oferta') THEN
    CREATE ROLE gesthor_oferta NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOINHERIT;
  END IF;
END
$$;
--> statement-breakpoint
GRANT gesthor_oferta, gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
-- Quién administra la plataforma. Ningún rol de la app puede escribir aquí: se nombra a mano en la base (guía de
-- despliegue). Quien pierde su segundo factor deja de serlo.
CREATE TABLE IF NOT EXISTS plataforma.operadores (
  cuenta_id uuid PRIMARY KEY REFERENCES plataforma.segundos_factores (cuenta_id) ON DELETE CASCADE,
  -- Rastro de cuándo se nombró: se hace a mano y no pasa por el registro de actividad.
  desde timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
-- La 0 es el borrador; las demás son publicaciones y no cambian.
CREATE TABLE IF NOT EXISTS plataforma.ofertas (
  numero integer PRIMARY KEY CHECK (numero >= 0),
  -- Sube con cada guardado: una pestaña vieja no pisa a la otra. En una publicación, la que se publicó.
  revision integer NOT NULL CHECK (revision > 0),
  publicada_en timestamptz,
  publicada_por uuid REFERENCES plataforma.cuentas (id),
  CONSTRAINT ofertas_publicacion CHECK (
    (numero = 0) = (publicada_en IS NULL) AND (numero = 0) = (publicada_por IS NULL))
);
--> statement-breakpoint
-- Repetir la publicación de una revisión no crea otra.
CREATE UNIQUE INDEX IF NOT EXISTS ofertas_una_por_revision ON plataforma.ofertas (revision) WHERE numero > 0;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.oferta_planes (
  numero integer NOT NULL REFERENCES plataforma.ofertas (numero),
  plan_id uuid NOT NULL,
  orden smallint NOT NULL CHECK (orden BETWEEN 1 AND 6),
  nombre text NOT NULL CHECK (char_length(nombre) BETWEEN 2 AND 30),
  frase text NOT NULL CHECK (char_length(frase) BETWEEN 2 AND 90),
  precio_habitacion numeric(18,2) NOT NULL
    CHECK (precio_habitacion BETWEEN 1000 AND 100000 AND precio_habitacion = trunc(precio_habitacion)),
  minimo_sede numeric(18,2) NOT NULL
    CHECK (minimo_sede BETWEEN precio_habitacion AND 5000000 AND minimo_sede = trunc(minimo_sede)),
  modulos text[] NOT NULL CHECK (cardinality(modulos) <= 60 AND array_position(modulos, NULL) IS NULL),
  recomendado boolean NOT NULL,
  PRIMARY KEY (numero, plan_id),
  UNIQUE (numero, orden)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS oferta_planes_un_recomendado ON plataforma.oferta_planes (numero) WHERE recomendado;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS plataforma.oferta_sueltos (
  numero integer NOT NULL REFERENCES plataforma.ofertas (numero),
  modulo text NOT NULL CHECK (modulo ~ '^[a-z][a-z0-9]*(-[a-z0-9]+)*$' AND length(modulo) <= 60),
  precio numeric(18,2) NOT NULL CHECK (precio BETWEEN 1000 AND 5000000 AND precio = trunc(precio)),
  PRIMARY KEY (numero, modulo)
);
--> statement-breakpoint
-- Lo publicado puede estar contratado: no se edita, no se borra ni se le agrega nada después.
CREATE OR REPLACE FUNCTION plataforma.oferta_inmutable() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog
  AS $$
BEGIN
  IF TG_OP = 'TRUNCATE' THEN
    RAISE EXCEPTION 'oferta: lo publicado no se borra' USING ERRCODE = '42501';
  ELSIF TG_OP = 'INSERT' THEN
    IF NEW.numero > 0 AND NOT EXISTS (
      SELECT 1 FROM plataforma.ofertas o WHERE o.numero = NEW.numero AND o.publicada_en = now()) THEN
      RAISE EXCEPTION 'oferta: lo publicado no cambia' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  ELSIF OLD.numero > 0 OR (TG_OP = 'UPDATE' AND NEW.numero > 0) THEN
    RAISE EXCEPTION 'oferta: lo publicado no cambia' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.oferta_inmutable() FROM PUBLIC;
--> statement-breakpoint
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ofertas', 'oferta_planes', 'oferta_sueltos'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS oferta_inmutable ON plataforma.%I', t);
    EXECUTE format('CREATE TRIGGER oferta_inmutable BEFORE %s ON plataforma.%I FOR EACH ROW '
      'EXECUTE FUNCTION plataforma.oferta_inmutable()',
      CASE WHEN t = 'ofertas' THEN 'UPDATE OR DELETE' ELSE 'INSERT OR UPDATE OR DELETE' END, t);
    EXECUTE format('ALTER TABLE plataforma.%I ENABLE ALWAYS TRIGGER oferta_inmutable', t);
    EXECUTE format('DROP TRIGGER IF EXISTS oferta_sin_vaciar ON plataforma.%I', t);
    EXECUTE format('CREATE TRIGGER oferta_sin_vaciar BEFORE TRUNCATE ON plataforma.%I '
      'EXECUTE FUNCTION plataforma.oferta_inmutable()', t);
    EXECUTE format('ALTER TABLE plataforma.%I ENABLE ALWAYS TRIGGER oferta_sin_vaciar', t);
  END LOOP;
END
$$;
--> statement-breakpoint
-- Los planes recomendados para empezar, en borrador: nadie los ve hasta que se publiquen. Solo la primera vez.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM plataforma.ofertas) THEN
    RETURN;
  END IF;
  INSERT INTO plataforma.ofertas (numero, revision) VALUES (0, 1);
  INSERT INTO plataforma.oferta_planes
    (numero, plan_id, orden, nombre, frase, precio_habitacion, minimo_sede, modulos, recomendado) VALUES
    (0, 'c1f1b5f0-6a0e-4b52-9a53-0d6f7f0a1001', 1, 'Esencial',
     'Todo para recibir huéspedes: habitaciones, precios, reservas y limpieza.', 6000, 99000, '{}', true),
    (0, 'c1f1b5f0-6a0e-4b52-9a53-0d6f7f0a1002', 2, 'Con factura',
     'Lo del Esencial y la factura electrónica desde la misma cuenta.', 7000, 129000,
     '{facturacion-electronica}', false),
    (0, 'c1f1b5f0-6a0e-4b52-9a53-0d6f7f0a1003', 3, 'Vende en línea',
     'Recibe reservas de tu página y de los canales, y factura.', 12000, 239000,
     '{facturacion-electronica,motor-reservas,channel-manager}', false);
  INSERT INTO plataforma.oferta_sueltos (numero, modulo, precio) VALUES
    (0, 'facturacion-electronica', 39000), (0, 'motor-reservas', 49000), (0, 'channel-manager', 69000);
END
$$;
--> statement-breakpoint
GRANT CREATE ON SCHEMA plataforma TO gesthor_identidad, gesthor_oferta;
--> statement-breakpoint
GRANT USAGE ON SCHEMA plataforma TO gesthor_oferta;
--> statement-breakpoint
GRANT SELECT ON plataforma.operadores TO gesthor_identidad;
--> statement-breakpoint
GRANT SELECT ON plataforma.ofertas, plataforma.oferta_planes, plataforma.oferta_sueltos TO gesthor_app, gesthor_oferta;
--> statement-breakpoint
GRANT INSERT, UPDATE (revision) ON plataforma.ofertas TO gesthor_oferta;
--> statement-breakpoint
GRANT INSERT, DELETE ON plataforma.oferta_planes, plataforma.oferta_sueltos TO gesthor_oferta;
--> statement-breakpoint
-- ¿La sesión del contexto es de un operador, abierta con contraseña y código, y en un equipo que no es compartido?
CREATE OR REPLACE FUNCTION plataforma.operador_vigente(p_sid uuid)
  RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog
  AS $$
  SELECT plataforma.sesion_vigente(p_sid) AND EXISTS (
    SELECT 1 FROM plataforma.sesiones s JOIN plataforma.operadores o ON o.cuenta_id = s.cuenta_id
     WHERE s.id = p_sid AND s.metodo = 'otp' AND s.dispositivo_id IS NULL);
$$;
--> statement-breakpoint
-- Reemplaza el borrador entero. null si otra pestaña lo guardó antes.
CREATE OR REPLACE FUNCTION plataforma.guardar_oferta(p_sid uuid, p_revision integer, p_oferta jsonb)
  RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'guardar_oferta: solo para un operador' USING ERRCODE = '42501';
  END IF;
  UPDATE plataforma.ofertas SET revision = revision + 1 WHERE numero = 0 AND revision = p_revision;
  IF NOT FOUND THEN RETURN NULL; END IF;
  DELETE FROM plataforma.oferta_planes WHERE numero = 0;
  DELETE FROM plataforma.oferta_sueltos WHERE numero = 0;
  INSERT INTO plataforma.oferta_planes
      (numero, plan_id, orden, nombre, frase, precio_habitacion, minimo_sede, modulos, recomendado)
    SELECT 0, (p->>'planId')::uuid, i, p->>'nombre', p->>'frase', (p->>'precioHabitacion')::numeric,
           (p->>'minimoSede')::numeric, ARRAY(SELECT jsonb_array_elements_text(p->'modulos')),
           (p->>'recomendado')::boolean
      FROM jsonb_array_elements(p_oferta->'planes') WITH ORDINALITY AS x (p, i);
  INSERT INTO plataforma.oferta_sueltos (numero, modulo, precio)
    SELECT 0, s->>'modulo', (s->>'precio')::numeric FROM jsonb_array_elements(p_oferta->'sueltos') AS s;
  RETURN p_revision + 1;
END
$$;
--> statement-breakpoint
-- Publica el borrador tal como se revisó y devuelve su número; repetirlo devuelve el mismo. null si el borrador cambió.
CREATE OR REPLACE FUNCTION plataforma.publicar_oferta(p_sid uuid, p_revision integer)
  RETURNS integer
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog
  AS $$
DECLARE
  v_numero integer;
BEGIN
  IF plataforma.operador_vigente(p_sid) IS NOT TRUE THEN
    RAISE EXCEPTION 'publicar_oferta: solo para un operador' USING ERRCODE = '42501';
  END IF;
  PERFORM 1 FROM plataforma.ofertas WHERE numero = 0 AND revision = p_revision FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT o.numero INTO v_numero FROM plataforma.ofertas o WHERE o.numero > 0 AND o.revision = p_revision;
  IF FOUND THEN RETURN v_numero; END IF;
  SELECT max(o.numero) + 1 INTO v_numero FROM plataforma.ofertas o;
  INSERT INTO plataforma.ofertas (numero, revision, publicada_en, publicada_por)
    VALUES (v_numero, p_revision, now(), nullif(current_setting('app.usuario_id', true), '')::uuid);
  INSERT INTO plataforma.oferta_planes
      (numero, plan_id, orden, nombre, frase, precio_habitacion, minimo_sede, modulos, recomendado)
    SELECT v_numero, plan_id, orden, nombre, frase, precio_habitacion, minimo_sede, modulos, recomendado
      FROM plataforma.oferta_planes WHERE numero = 0;
  INSERT INTO plataforma.oferta_sueltos (numero, modulo, precio)
    SELECT v_numero, modulo, precio FROM plataforma.oferta_sueltos WHERE numero = 0;
  RETURN v_numero;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION plataforma.operador_vigente(uuid), plataforma.guardar_oferta(uuid, integer, jsonb),
  plataforma.publicar_oferta(uuid, integer) FROM PUBLIC;
--> statement-breakpoint
ALTER FUNCTION plataforma.operador_vigente(uuid) OWNER TO gesthor_identidad;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.operador_vigente(uuid) TO gesthor_app, gesthor_oferta;
--> statement-breakpoint
ALTER FUNCTION plataforma.guardar_oferta(uuid, integer, jsonb) OWNER TO gesthor_oferta;
--> statement-breakpoint
ALTER FUNCTION plataforma.publicar_oferta(uuid, integer) OWNER TO gesthor_oferta;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION plataforma.guardar_oferta(uuid, integer, jsonb), plataforma.publicar_oferta(uuid, integer)
  TO gesthor_app;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA plataforma FROM gesthor_identidad, gesthor_oferta;
--> statement-breakpoint
REVOKE gesthor_oferta, gesthor_identidad FROM CURRENT_USER;
