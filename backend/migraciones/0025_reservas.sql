-- Reserva rápida (#80, ADR-0017): qué se vendió, a cuánto y con qué condiciones. Las noches ocupadas siguen en
-- estadias. Nada se cambia ni se borra: cancelar es de #95. Compatible con la API anterior, que no escribe estadias.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.reservas (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  id uuid NOT NULL,
  -- El que se dicta por teléfono. Consecutivo por sede; lo asigna quien tiene el turno de reservas.
  numero integer NOT NULL CHECK (numero >= 1001),
  -- El tipo que se prometió, aunque la habitación cambie después de tipo.
  tipo_id uuid NOT NULL,
  personas smallint NOT NULL CHECK (personas BETWEEN 1 AND 20),
  -- NULL: no autorizó el uso de sus datos o el registro de huéspedes está cerrado (ADR-0015).
  huesped_id uuid,
  politica integer NOT NULL,
  PRIMARY KEY (empresa_id, id),
  CONSTRAINT reservas_de_sede UNIQUE (empresa_id, sede_id, id),
  CONSTRAINT reservas_numero_unico UNIQUE (empresa_id, sede_id, numero),
  -- Todas sin cascada: lo que tiene reservas no se elimina.
  CONSTRAINT reservas_tipo FOREIGN KEY (empresa_id, sede_id, tipo_id)
    REFERENCES public.tipos_habitacion (empresa_id, sede_id, id),
  CONSTRAINT reservas_huesped FOREIGN KEY (empresa_id, huesped_id)
    REFERENCES public.huespedes (empresa_id, id),
  CONSTRAINT reservas_politica FOREIGN KEY (empresa_id, sede_id, politica)
    REFERENCES public.politicas_sede (empresa_id, sede_id, numero)
);
--> statement-breakpoint
-- El precio de cada noche como se vendió: cambiar la tarifa después no lo toca. El total es su suma y no se guarda.
CREATE TABLE IF NOT EXISTS public.noches_reserva (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  reserva_id uuid NOT NULL,
  fecha date NOT NULL,
  -- Tope: 100 millones y otros 100 por cada una de 19 personas adicionales (0019).
  precio numeric(18,2) NOT NULL,
  PRIMARY KEY (empresa_id, sede_id, reserva_id, fecha),
  CONSTRAINT noches_reserva_reserva FOREIGN KEY (empresa_id, sede_id, reserva_id)
    REFERENCES public.reservas (empresa_id, sede_id, id),
  CONSTRAINT noches_reserva_fecha CHECK (fecha >= DATE '2020-01-01' AND fecha < DATE '2101-01-01'),
  CONSTRAINT noches_reserva_precio CHECK (precio BETWEEN 1000 AND 2000000000 AND precio = trunc(precio))
);
--> statement-breakpoint
-- Sin DEFAULT a propósito: ninguna ruta ha escrito estadías, así que la tabla está vacía. Si no lo está, falla aquí.
ALTER TABLE public.estadias ADD COLUMN IF NOT EXISTS reserva_id uuid NOT NULL;
--> statement-breakpoint
ALTER TABLE public.estadias
  DROP CONSTRAINT IF EXISTS estadias_reserva,
  DROP CONSTRAINT IF EXISTS estadias_reserva_unica,
  ADD CONSTRAINT estadias_reserva FOREIGN KEY (empresa_id, sede_id, reserva_id)
    REFERENCES public.reservas (empresa_id, sede_id, id),
  -- Hoy una reserva es una habitación. Partir una estadía entre dos habitaciones (#103) quita esta restricción.
  ADD CONSTRAINT estadias_reserva_unica UNIQUE (empresa_id, sede_id, reserva_id);
--> statement-breakpoint
DO $$
DECLARE
  tabla text;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['reservas', 'noches_reserva'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tabla);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tabla);
    EXECUTE format('DROP POLICY IF EXISTS aislamiento ON public.%I', tabla);
    EXECUTE format('CREATE POLICY aislamiento ON public.%I FOR ALL
      TO gesthor_app, gesthor_worker, gesthor_lectura
      USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
      WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id())', tabla);
    -- Hoy nadie cambia ni borra; quedan puestas para #85, #95 y #98 (#187).
    EXECUTE format('DROP POLICY IF EXISTS cambiar_en_sede_activa ON public.%I', tabla);
    EXECUTE format('CREATE POLICY cambiar_en_sede_activa ON public.%I AS RESTRICTIVE FOR UPDATE
      TO gesthor_app, gesthor_worker, gesthor_lectura
      USING (sede_id = public.app_sede_id())', tabla);
    EXECUTE format('DROP POLICY IF EXISTS borrar_en_sede_activa ON public.%I', tabla);
    EXECUTE format('CREATE POLICY borrar_en_sede_activa ON public.%I AS RESTRICTIVE FOR DELETE
      TO gesthor_app, gesthor_worker, gesthor_lectura
      USING (sede_id = public.app_sede_id())', tabla);
  END LOOP;
END
$$;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, id, numero, tipo_id, personas, huesped_id, politica)
  ON public.reservas TO gesthor_app;
--> statement-breakpoint
GRANT SELECT, INSERT (empresa_id, sede_id, reserva_id, fecha, precio)
  ON public.noches_reserva TO gesthor_app;
--> statement-breakpoint
GRANT INSERT (reserva_id) ON public.estadias TO gesthor_app;
--> statement-breakpoint
-- Regla de reservas sobre una tabla de empresas (ADR-0014, punto 4). VOLATILE a propósito: si el UPDATE esperó a una
-- venta en curso, aquí ya la ve confirmada.
CREATE OR REPLACE FUNCTION public.sede_sin_noches_vendidas() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  previas text := coalesce(current_setting('app.sedes', true), '');
  vendidas boolean;
BEGIN
  -- Quien la apaga puede estar parado en otra sede: sin esto, RLS escondería las ventas y se apagaría con ellas.
  PERFORM set_config('app.sedes', NEW.id::text, true);
  SELECT EXISTS (SELECT 1 FROM public.estadias e
                  WHERE e.empresa_id = NEW.empresa_id AND e.sede_id = NEW.id
                    AND e.salida > (now() AT TIME ZONE 'America/Bogota')::date) INTO vendidas;
  PERFORM set_config('app.sedes', previas, true);
  IF vendidas THEN
    RAISE EXCEPTION 'sedes: tiene noches vendidas desde hoy'
      USING ERRCODE = '23503', CONSTRAINT = 'sedes_con_noches_vendidas';
  END IF;
  RETURN NULL;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.sede_sin_noches_vendidas() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS sede_sin_noches_vendidas ON public.sedes;
--> statement-breakpoint
CREATE TRIGGER sede_sin_noches_vendidas AFTER UPDATE OF estado ON public.sedes
  FOR EACH ROW WHEN (OLD.estado = 'activa' AND NEW.estado = 'inactiva')
  EXECUTE FUNCTION public.sede_sin_noches_vendidas();
