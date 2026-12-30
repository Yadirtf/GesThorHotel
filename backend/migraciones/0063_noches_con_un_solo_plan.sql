-- Al guardar una venta se revisa cada noche. Según las estadísticas del momento, PostgreSQL volvía a planear la misma
-- consulta para cada una: en un grupo de 20 habitaciones por un año, 7.320 veces. Con un plan que se reutiliza, que siempre
-- entra por las llaves, el tiempo no depende de eso (#109). La regla no cambia.
SET LOCAL lock_timeout = '5s';
--> statement-breakpoint
ALTER FUNCTION public.noche_de_su_estadia() SET plan_cache_mode = force_generic_plan;
