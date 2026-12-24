-- Firma de la hoja de llegada (#98, ADR-0032). Opcional: nada depende de ella y la API anterior no la usa.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS public.firmas_llegada (
  empresa_id uuid NOT NULL,
  sede_id uuid NOT NULL,
  -- Una por llegada, y no se reemplaza.
  llegada_id uuid NOT NULL,
  -- El número de la autorización de datos que la cubría: es la prueba que pide la Ley 1581.
  autorizacion integer NOT NULL CHECK (autorizacion >= 1),
  -- La hoja como se mostró y su firma, juntas: nonce, cifrado y etiqueta (ADR-0015).
  cifrado bytea NOT NULL,
  llave text NOT NULL,
  -- La pone la base: la API no tiene permiso para escribirla.
  registrada_en timestamptz(3) NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (empresa_id, llegada_id),
  CONSTRAINT firmas_llegada_de FOREIGN KEY (empresa_id, llegada_id)
    REFERENCES public.llegadas (empresa_id, id),
  CONSTRAINT firmas_llegada_forma CHECK (
    octet_length(cifrado) BETWEEN 100 AND 24576 AND llave ~ '^[0-9a-f]{16}$')
);
--> statement-breakpoint
ALTER TABLE public.firmas_llegada ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.firmas_llegada FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
DROP POLICY IF EXISTS aislamiento ON public.firmas_llegada;
--> statement-breakpoint
CREATE POLICY aislamiento ON public.firmas_llegada FOR ALL
  TO gesthor_app, gesthor_worker, gesthor_lectura
  USING (empresa_id = public.app_empresa_id() AND sede_id = ANY (public.app_sedes()))
  WITH CHECK (empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id());
--> statement-breakpoint
-- Sin UPDATE ni DELETE: lo firmado no cambia.
GRANT SELECT, INSERT (empresa_id, sede_id, llegada_id, autorizacion, cifrado, llave)
  ON public.firmas_llegada TO gesthor_app;
--> statement-breakpoint
-- Lo que las llaves no dicen: es de la llegada vigente, en esa sede, de alguien cuya última decisión es que sí. Corre
-- después de RLS, que ya dijo si se puede escribir ahí.
CREATE OR REPLACE FUNCTION public.firma_de_quien_llego() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.llegadas l
      JOIN public.estadias e ON e.empresa_id = l.empresa_id AND e.sede_id = l.sede_id
                            AND e.reserva_id = l.reserva_id AND e.llegada_id = l.id
      CROSS JOIN LATERAL (
        SELECT a.numero, a.decision FROM public.autorizaciones_huesped a
         WHERE a.empresa_id = l.empresa_id AND a.huesped_id = l.huesped_id
         ORDER BY a.numero DESC LIMIT 1) u
     WHERE l.empresa_id = NEW.empresa_id AND l.sede_id = NEW.sede_id AND l.id = NEW.llegada_id
       AND u.decision = 'otorgada' AND u.numero = NEW.autorizacion) THEN
    RAISE EXCEPTION 'firmas_llegada: no es de quien se aloja o no la autorizó'
      USING ERRCODE = '23514', CONSTRAINT = 'firma_de_quien_llego';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.firma_de_quien_llego() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS firma_de_quien_llego ON public.firmas_llegada;
--> statement-breakpoint
CREATE TRIGGER firma_de_quien_llego AFTER INSERT ON public.firmas_llegada
  FOR EACH ROW EXECUTE FUNCTION public.firma_de_quien_llego();
