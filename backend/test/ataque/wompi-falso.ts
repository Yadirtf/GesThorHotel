// Wompi de mentira para la API atacada: se carga con --import y ninguna consulta sale a internet.
// La transacción dice qué responder: «<estado>_<centavos>_<referencia>», p. ej. «APPROVED_9900000_gta-…».
// Con «USD-APPROVED» la moneda es otra; con «CAIDA» Wompi no contesta. Cualquier otra no existe (404).
// Varios estados con guion son una secuencia, uno por consulta: «VOIDED-APPROVED_…», «CAIDA-APPROVED_…».
const consultas = new Map<string, number>();
const real = globalThis.fetch;
/** Lo que dice Wompi al rechazar, con lo peor que podría traer: control, dirección del texto, HTML y demasiado largo. */
const MOTIVO = `Fondos\u202e insuficientes\r\n\u0000<b>${'x'.repeat(400)}</b>`;
const RUTA = 'https://sandbox.wompi.co/v1/transactions/';

globalThis.fetch = async (destino, opciones): Promise<Response> => {
  const url = destino instanceof Request ? destino.url : destino.toString();
  if (!url.startsWith(RUTA)) return real(destino, opciones);
  const id = url.slice(RUTA.length);
  const partes = /^(?:(USD)-)?([A-Z]+(?:-[A-Z]+)*)_(\d+)_(.+)$/.exec(id);
  if (!partes) return new Response('{}', { status: 404 });
  const [, moneda = 'COP', secuencia = '', centavos, reference] = partes;
  const estados = secuencia.split('-');
  const vez = consultas.get(id) ?? 0;
  consultas.set(id, vez + 1);
  const status = estados[Math.min(vez, estados.length - 1)];
  if (status === 'CAIDA') throw new TypeError('fetch failed');
  return Response.json({
    data: {
      id,
      reference,
      status,
      amount_in_cents: Number(centavos),
      currency: moneda,
      status_message: status === 'DECLINED' ? MOTIVO : null,
    },
  });
};
