import { createHash } from 'node:crypto';

export const SECRETO_EVENTOS = 'test_events_0123456789abcdefghij';
export const TX = '1234-1610641025-49201';
const PROPIEDADES = ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'];

interface Cambios {
  readonly event?: string;
  readonly transaction?: object;
  readonly properties?: readonly string[];
  readonly checksum?: string;
  readonly secreto?: string;
}

/** Un evento como los de Wompi, firmado con su fórmula hecha aparte del código que se prueba. */
export function eventoDeWompi(cambios: Cambios = {}): string {
  const transaction: Record<string, unknown> = {
    id: TX,
    amount_in_cents: 4_490_000,
    reference: 'gta-1',
    customer_email: 'ana@hotel.test',
    status: 'APPROVED',
    ...cambios.transaction,
  };
  const properties = cambios.properties ?? PROPIEDADES;
  const timestamp = 1_530_291_411;
  const valores = properties.map((p) => String(transaction[p.replace('transaction.', '')]));
  const texto = `${valores.join('')}${timestamp}${cambios.secreto ?? SECRETO_EVENTOS}`;
  return JSON.stringify({
    event: cambios.event ?? 'transaction.updated',
    data: { transaction },
    environment: 'test',
    signature: {
      properties,
      checksum: cambios.checksum ?? createHash('sha256').update(texto).digest('hex').toUpperCase(),
    },
    timestamp,
    sent_at: '2026-12-23T16:45:05.000Z',
  });
}
