import { sql } from 'drizzle-orm';

/** La empresa y la sede salen siempre del contexto de la transacción, nunca de lo que llega. */
export const EN_SEDE = sql`empresa_id = public.app_empresa_id() AND sede_id = public.app_sede_id()`;
export const LLAVE_SEDE = sql`public.app_empresa_id(), public.app_sede_id()`;
