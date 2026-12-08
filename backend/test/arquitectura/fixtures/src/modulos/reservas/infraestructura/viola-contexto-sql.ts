// no-restricted-syntax (contexto RLS): fija app.empresa_id a mano y usa sql.raw.
import { sql } from 'drizzle-orm';

export const fijarEmpresa = "select set_config('app.empresa_id', $1, true)";

export const consultaCruda = (texto: string) => sql.raw(texto);
