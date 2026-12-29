-- El huésped se va antes de lo reservado (#102, ADR-0036): con el check-in hecho, la salida se puede adelantar hasta hoy,
-- sin bajar de la primera noche que usó. La API anterior sigue funcionando: no acorta con check-in.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
LOCK TABLE public.estadias IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
-- De 0038: lo que ya pasó no se reescribe. De una que ya empezó cambia la salida, y solo quien llegó se va antes.
CREATE OR REPLACE FUNCTION public.estadia_pasada_no_cambia() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  hoy date := public.hoy_en_hotel();
BEGIN
  IF OLD.salida < hoy OR (OLD.entrada < hoy
      AND (NEW.habitacion_id <> OLD.habitacion_id OR NEW.entrada <> OLD.entrada
        OR (NEW.salida < OLD.salida AND (OLD.llegada_id IS NULL OR NEW.salida < hoy)))) THEN
    RAISE EXCEPTION 'estadias: lo que ya pasó no se cambia'
      USING ERRCODE = '23514', CONSTRAINT = 'estadia_pasada_no_cambia';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
-- De 0057. Quien se va el mismo día en que llegó paga esa noche y hace el check-out ese día, aunque su salida sea mañana.
CREATE OR REPLACE FUNCTION public.estadia_con_llegada() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE
  igual boolean := NEW.llegada_id IS NOT DISTINCT FROM OLD.llegada_id AND NEW.habitacion_id = OLD.habitacion_id
    AND NEW.entrada = OLD.entrada AND NEW.salida = OLD.salida;
  primera date := (SELECT l.primera_noche FROM public.llegadas l
                    WHERE l.empresa_id = NEW.empresa_id AND l.id = NEW.llegada_id);
  hoy date := public.hoy_en_hotel();
BEGIN
  IF OLD.salida_id IS NOT NULL OR NEW.salida_id IS NOT NULL THEN
    IF NOT igual OR (OLD.salida_id IS NOT NULL AND NEW.salida_id IS NOT NULL)
        OR (NEW.salida_id IS NOT NULL AND NEW.salida > hoy
          AND (primera IS NULL OR primera > hoy OR NEW.salida <> primera + 1)) THEN
      RAISE EXCEPTION 'estadias: la salida se registra o se deshace sola, desde el día en que se va'
        USING ERRCODE = '23514', CONSTRAINT = 'estadia_con_salida';
    END IF;
  ELSIF NEW.llegada_id IS NOT NULL AND (NEW.llegada_id <> OLD.llegada_id
      OR NEW.habitacion_id <> OLD.habitacion_id OR NEW.entrada <> OLD.entrada
      OR (NEW.salida < OLD.salida AND (primera IS NULL OR NEW.salida < greatest(hoy, primera + 1)))) THEN
    RAISE EXCEPTION 'estadias: ya llegó, solo se alarga o se va antes'
      USING ERRCODE = '23514', CONSTRAINT = 'estadia_con_llegada';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
-- La salida que tenía antes de acortarla; NULL: nadie la acortó, o ya se le devolvieron las noches. La escribe la base.
ALTER TABLE public.estadias ADD COLUMN IF NOT EXISTS salida_reservada date;
--> statement-breakpoint
-- Con noches quitadas no se deshace la llegada: cancelar cobraría el 20 % de las que quedan, y no de las que reservó.
CREATE OR REPLACE FUNCTION public.recordar_salida_reservada() RETURNS trigger
  LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
BEGIN
  IF NEW.salida < OLD.salida AND OLD.llegada_id IS NOT NULL THEN
    NEW.salida_reservada := coalesce(OLD.salida_reservada, OLD.salida);
  ELSIF NEW.salida >= OLD.salida_reservada THEN
    NEW.salida_reservada := NULL;
  END IF;
  IF NEW.salida_reservada IS NOT NULL AND NEW.llegada_id IS DISTINCT FROM OLD.llegada_id THEN
    RAISE EXCEPTION 'estadias: se le quitaron noches, la llegada no se deshace'
      USING ERRCODE = '23503', CONSTRAINT = 'estadia_acortada';
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE EXECUTE ON FUNCTION public.recordar_salida_reservada() FROM PUBLIC;
--> statement-breakpoint
DROP TRIGGER IF EXISTS recordar_salida_reservada ON public.estadias;
--> statement-breakpoint
CREATE TRIGGER recordar_salida_reservada BEFORE UPDATE OF salida, llegada_id ON public.estadias
  FOR EACH ROW EXECUTE FUNCTION public.recordar_salida_reservada();
--> statement-breakpoint
-- Lo que ya debe una empresa no baja. La función y su restricción son de 0055.
DROP TRIGGER IF EXISTS acortar_sin_traslado ON public.estadias;
--> statement-breakpoint
CREATE TRIGGER acortar_sin_traslado AFTER UPDATE OF salida ON public.estadias
  FOR EACH ROW WHEN (NEW.salida < OLD.salida)
  EXECUTE FUNCTION public.llegada_sin_traslado();
