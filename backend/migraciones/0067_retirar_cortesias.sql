-- Retirar pruebas y regalos desde la consola (#112, ADR-0011). Compatible con la API anterior, que no los retira.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
-- La función del disparador es de gesthor_identidad: sin ser suyo no se puede volver a enlazar.
GRANT gesthor_identidad TO CURRENT_USER;
--> statement-breakpoint
-- Lo pagado solo lo enciende y lo corta su pago: ningún corte a mano toca una suscripción.
ALTER TABLE public.movimientos_derecho DROP CONSTRAINT IF EXISTS movimientos_derecho_pago;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho ADD CONSTRAINT movimientos_derecho_pago
  CHECK ((origen = 'suscripcion') = (pago_ref IS NOT NULL)) NOT VALID;
--> statement-breakpoint
ALTER TABLE public.movimientos_derecho VALIDATE CONSTRAINT movimientos_derecho_pago;
--> statement-breakpoint
-- También retirar es de un operador: hasta aquí el disparador solo miraba lo que se daba.
DROP TRIGGER IF EXISTS exigir_operador ON public.movimientos_derecho;
--> statement-breakpoint
CREATE TRIGGER exigir_operador AFTER INSERT ON public.movimientos_derecho FOR EACH ROW
  WHEN (NEW.pago_ref IS NULL)
  EXECUTE FUNCTION plataforma.exigir_operador_en_cortesia();
--> statement-breakpoint
REVOKE gesthor_identidad FROM CURRENT_USER;
