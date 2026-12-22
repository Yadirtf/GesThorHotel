-- Perfil del huésped y su autorización de datos (#72, ADR-0015). Es de la empresa, no de la sede: un huésped es uno
-- solo para toda la cadena. El número de documento va cifrado y se busca por un HMAC (documento_indice).
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- Quién responde por los datos y cómo contactarlo, tal como se le dijo al huésped (Ley 1581, art. 12). Un cambio es
-- una fila nueva: cada autorización apunta a la que se leyó.
CREATE TABLE IF NOT EXISTS public.responsables_datos (
  empresa_id uuid NOT NULL REFERENCES public.empresas (empresa_id),
  numero integer NOT NULL CHECK (numero >= 1),
  razon_social text NOT NULL CHECK (length(razon_social) BETWEEN 2 AND 200),
  nit text NOT NULL CHECK (nit ~ '^[1-9][0-9]{5,14}$'),
  correo text NOT NULL CHECK (length(correo) BETWEEN 5 AND 254 AND correo ~ '^[!-?A-~]+@[!-?A-~]+\.[!-?A-~]+$'),
  telefono text NOT NULL CHECK (telefono ~ '^\+[1-9][0-9]{6,14}$'),
  definido_por uuid NOT NULL DEFAULT nullif(current_setting('app.usuario_id', true), '')::uuid,
  definido_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, numero)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.huespedes (
  empresa_id uuid NOT NULL REFERENCES public.empresas (empresa_id),
  id uuid NOT NULL,
  nombres text NOT NULL,
  apellidos text,
  telefono text,
  documento_tipo text,
  documento_cifrado bytea,
  documento_indice bytea,
  documento_llave text,
  version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT huespedes_nombres CHECK (nombres = btrim(nombres) AND length(nombres) BETWEEN 1 AND 80),
  CONSTRAINT huespedes_apellidos CHECK (apellidos = btrim(apellidos) AND length(apellidos) BETWEEN 1 AND 80),
  CONSTRAINT huespedes_telefono CHECK (telefono ~ '^\+[1-9][0-9]{6,14}$'),
  CONSTRAINT huespedes_documento_tipo CHECK (documento_tipo IN ('cc', 'ce', 'ppt', 'pasaporte')),
  CONSTRAINT huespedes_documento_completo CHECK (
    num_nonnulls(documento_tipo, documento_cifrado, documento_indice, documento_llave) IN (0, 4)),
  -- 12 de nonce y 16 de etiqueta alrededor del número (de 3 a 15 caracteres): un número sin cifrar no cabe.
  CONSTRAINT huespedes_documento_forma CHECK (octet_length(documento_cifrado) BETWEEN 31 AND 43
    AND octet_length(documento_indice) = 32 AND documento_llave ~ '^[0-9a-f]{16}$'),
  CONSTRAINT huespedes_identificable CHECK (telefono IS NOT NULL OR documento_tipo IS NOT NULL),
  CONSTRAINT huespedes_documento_unico UNIQUE (empresa_id, documento_indice)
);
--> statement-breakpoint
-- Un teléfono puede ser de varios: una familia lo comparte.
CREATE INDEX IF NOT EXISTS huespedes_por_telefono
  ON public.huespedes (empresa_id, telefono, id) WHERE telefono IS NOT NULL;
--> statement-breakpoint
-- Cada autorización o retiro, sin cambios posteriores. Rige la de mayor número.
CREATE TABLE IF NOT EXISTS public.autorizaciones_huesped (
  empresa_id uuid NOT NULL,
  huesped_id uuid NOT NULL,
  numero integer NOT NULL CHECK (numero >= 1),
  decision text NOT NULL CHECK (decision IN ('otorgada', 'revocada')),
  version_texto text NOT NULL CHECK (version_texto ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  responsable integer NOT NULL,
  canal text NOT NULL CHECK (canal IN ('presencial', 'telefono', 'whatsapp')),
  -- A qué número se le envió el texto: ese chat es el soporte, aunque después cambie el celular de la ficha.
  telefono text CHECK (telefono ~ '^\+[1-9][0-9]{6,14}$'),
  tomada_por uuid NOT NULL DEFAULT nullif(current_setting('app.usuario_id', true), '')::uuid,
  registrada_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, huesped_id, numero),
  CONSTRAINT autorizaciones_soporte CHECK (
    (telefono IS NOT NULL) = (canal = 'whatsapp' AND decision = 'otorgada')),
  CONSTRAINT autorizaciones_primera CHECK (numero > 1 OR decision = 'otorgada'),
  CONSTRAINT autorizaciones_huesped_perfil FOREIGN KEY (empresa_id, huesped_id)
    REFERENCES public.huespedes (empresa_id, id),
  CONSTRAINT autorizaciones_huesped_responsable FOREIGN KEY (empresa_id, responsable)
    REFERENCES public.responsables_datos (empresa_id, numero)
);
--> statement-breakpoint
ALTER TABLE public.responsables_datos ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.responsables_datos FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.huespedes ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.huespedes FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.autorizaciones_huesped ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.autorizaciones_huesped FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.responsables_datos;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.responsables_datos FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id()) WITH CHECK (empresa_id = public.app_empresa_id());
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.huespedes;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.huespedes FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id()) WITH CHECK (empresa_id = public.app_empresa_id());
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.autorizaciones_huesped;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.autorizaciones_huesped FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id()) WITH CHECK (empresa_id = public.app_empresa_id());
--> statement-breakpoint
-- Quién y cuándo los pone la base: la API no puede escribirlos. Nadie borra, y los otros roles no leen nada.
GRANT SELECT, INSERT (empresa_id, numero, razon_social, nit, correo, telefono)
  ON public.responsables_datos TO gesthor_app;
--> statement-breakpoint
GRANT SELECT,
  INSERT (empresa_id, id, nombres, apellidos, telefono, documento_tipo, documento_cifrado, documento_indice,
    documento_llave),
  UPDATE (nombres, apellidos, telefono, documento_tipo, documento_cifrado, documento_indice, documento_llave, version)
  ON public.huespedes TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, huesped_id, numero, decision, version_texto, responsable, canal, telefono)
  ON public.autorizaciones_huesped TO gesthor_app;
