import { derivarLlaveDeServicio, firmarPeticion } from '@gesthor/firma-borde';
import { inject } from 'vitest';
import { ipNueva, pedir, type Respuesta } from './cliente';

/** Avisos como los manda el Worker wompi-eventos (#76, ADR-0010), firmados bien o mal. */
export const RUTA = '/api/v1/borde/wompi/transacciones';

interface Firma {
  readonly emisor?: string;
  readonly llaveDe?: string;
  readonly maestro?: string;
  readonly ruta?: string;
  readonly metodo?: string;
  readonly destino?: string;
  readonly cuerpo?: string;
  readonly atraso?: number;
}
export const texto = (transaccionId: unknown) => JSON.stringify({ transaccionId });
export async function firmar(cuerpo: string, f: Firma = {}): Promise<string> {
  const emisor = f.emisor ?? 'wompi-eventos';
  const r = await firmarPeticion(
    { metodo: f.metodo ?? 'POST', ruta: f.ruta ?? RUTA, cuerpo: f.cuerpo ?? cuerpo },
    {
      secreto: await derivarLlaveDeServicio(
        f.maestro ?? inject('entorno').secretoBorde,
        f.llaveDe ?? emisor,
      ),
      emisor,
      destino: f.destino ?? 'nucleo',
      ahora: Math.floor(Date.now() / 1000) - (f.atraso ?? 0),
    },
  );
  if (!r.ok) throw new Error(r.error);
  return r.valor;
}
export const mandar = (crudo: string, firma?: string, ruta = RUTA): Promise<Respuesta> =>
  pedir('POST', ruta, {
    crudo,
    cabeceras: firma === undefined ? {} : { 'x-gesthor-firma': firma },
    desde: ipNueva(),
  });
export const avisar = async (id: unknown): Promise<Respuesta> =>
  mandar(texto(id), await firmar(texto(id)));
