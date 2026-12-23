import { Dinero } from '@gesthor/dominio';
import { z } from 'zod';
import type { Pasarela, PorCobrar, EnlaceDePago } from '../aplicacion/puertos/pasarela';
import type { LlavesPasarela } from './llaves-pasarela';
import type { Transaccion } from '../dominio/pago';
import { firmarPago } from './firma-wompi';

const TIEMPO_MAXIMO_MS = 5_000;
const BASE = 'https://sandbox.wompi.co/v1/transactions/';
const CHECKOUT = 'https://checkout.wompi.co/p/';
const ID = /^[\w-]{1,64}$/;

const ESTADOS = {
  PENDING: 'pendiente',
  DECLINED: 'rechazado',
  ERROR: 'rechazado',
  APPROVED: 'aprobado',
  VOIDED: 'anulado',
} as const satisfies Record<string, Transaccion['estado']>;

/** Solo lo que se usa: el resto trae datos de quien paga. */
const respuesta = z.object({
  data: z.object({
    id: z.string().regex(ID),
    reference: z.string().max(255),
    status: z.enum(['PENDING', 'DECLINED', 'ERROR', 'APPROVED', 'VOIDED']),
    amount_in_cents: z.int().nonnegative(),
    currency: z.string(),
    // Es un texto de ayuda: si llega raro, el pago se resuelve igual.
    status_message: z.string().nullish().catch(null),
  }),
});

const MAXIMO_MOTIVO = 200;
/** En una línea, sin caracteres de control y corto. */
const limpiar = (texto: string | null | undefined): string | null =>
  Array.from((texto ?? '').replace(/[\p{C}\s]+/gu, ' ').trim())
    .slice(0, MAXIMO_MOTIVO)
    .join('') || null;

/** Pregunta a Wompi con la llave privada: con la pública responde 404 (docs.wompi.co, «Transacciones»). */
export class PasarelaWompi implements Pasarela {
  /** `leerLlaves` solo acepta las de prueba. */
  readonly modo = 'prueba';

  constructor(
    private readonly llaves: LlavesPasarela,
    private readonly pedir: typeof fetch = fetch,
  ) {}

  /** Checkout Web de Wompi: se paga en su página y ningún programa suyo corre en la app. */
  enlazar(cobro: PorCobrar): EnlaceDePago {
    const { publica, integridad } = this.llaves;
    const datos = new URLSearchParams({
      'public-key': publica,
      currency: cobro.total.moneda,
      'amount-in-cents': cobro.total.centavos.toString(),
      reference: cobro.referencia,
      'signature:integrity': firmarPago(cobro, integridad),
      'expiration-time': cobro.venceEn.toISOString(),
    });
    return { enlace: `${CHECKOUT}?${datos.toString()}`, venceEn: cobro.venceEn };
  }

  async consultar(transaccionId: string): Promise<Transaccion | null> {
    if (!ID.test(transaccionId)) return null;
    const r = await this.pedir(`${BASE}${transaccionId}`, {
      headers: { authorization: `Bearer ${this.llaves.privada}` },
      redirect: 'error',
      signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
    });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`Wompi respondió ${r.status}`);
    const leida = respuesta.safeParse(await r.json());
    // Sin el detalle: podría copiar datos de quien paga en los registros.
    if (!leida.success) throw new Error('Wompi respondió algo que no se entiende');
    const { id, reference, status, amount_in_cents, currency, status_message } = leida.data.data;
    if (id !== transaccionId) throw new Error('Wompi respondió por otra transacción');
    const estado = ESTADOS[status];
    return {
      id,
      referencia: reference,
      estado,
      monto: currency === 'COP' ? Dinero.deCentavos(BigInt(amount_in_cents)) : null,
      motivoRechazo: estado === 'rechazado' ? limpiar(status_message) : null,
    };
  }
}
