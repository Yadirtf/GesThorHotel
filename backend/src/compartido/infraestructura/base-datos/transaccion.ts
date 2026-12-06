import type { NodePgDatabase } from 'drizzle-orm/node-postgres';

/** Transacción de Drizzle con el contexto de empresa ya fijado. Es lo único que reciben los repositorios. */
export type Transaccion = Parameters<Parameters<NodePgDatabase['transaction']>[0]>[0];
