-- Empresas y agencias a las que factura el hotel (#92, ADR-0026). Son de toda la cadena, no de una sede. El dígito de
-- verificación no se guarda: se calcula del NIT.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.companias (
  empresa_id uuid NOT NULL REFERENCES public.empresas (empresa_id),
  id uuid NOT NULL,
  nit text NOT NULL,
  razon_social text NOT NULL,
  correo text,
  telefono text,
  -- Sin plazo paga al salir. Con plazo y sin cupo, el crédito no tiene tope.
  plazo_dias smallint,
  cupo numeric(18,2),
  archivada boolean NOT NULL DEFAULT false,
  version integer NOT NULL DEFAULT 1,
  nombre_busqueda text NOT NULL GENERATED ALWAYS AS (public.nombre_para_buscar(razon_social)) STORED,
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT companias_nit_unico UNIQUE (empresa_id, nit),
  CONSTRAINT companias_nit CHECK (nit ~ '^[1-9][0-9]{5,14}$'),
  CONSTRAINT companias_razon_social CHECK (
    razon_social = btrim(razon_social) AND char_length(razon_social) BETWEEN 2 AND 200),
  CONSTRAINT companias_correo CHECK (
    length(correo) BETWEEN 5 AND 254 AND correo ~ '^[!-?A-~]+@[!-?A-~]+\.[!-?A-~]+$'),
  CONSTRAINT companias_telefono CHECK (telefono ~ '^\+[1-9][0-9]{6,14}$'),
  CONSTRAINT companias_contacto CHECK (num_nonnulls(correo, telefono) >= 1),
  CONSTRAINT companias_plazo CHECK (plazo_dias BETWEEN 1 AND 90),
  CONSTRAINT companias_cupo CHECK (
    cupo IS NULL OR (plazo_dias IS NOT NULL AND cupo BETWEEN 1 AND 1000000000 AND cupo = trunc(cupo))),
  CONSTRAINT companias_version CHECK (version >= 1)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS companias_por_nombre
  ON public.companias (empresa_id, archivada, nombre_busqueda, id);
--> statement-breakpoint
ALTER TABLE public.companias ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.companias FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.companias;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.companias FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id()) WITH CHECK (empresa_id = public.app_empresa_id());
--> statement-breakpoint
-- El NIT no se corrige y nada se borra: lo que se le facture quedará a ese NIT.
GRANT SELECT, INSERT (empresa_id, id, nit, razon_social, correo, telefono, plazo_dias, cupo),
  UPDATE (razon_social, correo, telefono, plazo_dias, cupo, archivada, version)
  ON public.companias TO gesthor_app;
