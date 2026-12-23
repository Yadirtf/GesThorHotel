// Wompi de mentira para la API atacada: se carga con --import y ninguna consulta sale a internet.
// La transacción dice qué responder: «<estado>_<centavos>_<referencia>», p. ej. «APPROVED_9900000_gta-…».
// Con «USD-APPROVED» la moneda es otra; con «CAIDA» Wompi no contesta. Cualquier otra no existe (404).
const real = globalThis.fetch;
const RUTA = 'https://sandbox.wompi.co/v1/transactions/';

globalThis.fetch = async (destino, opciones): Promise<Response> => {
  const url = destino instanceof Request ? destino.url : destino.toString();
  if (!url.startsWith(RUTA)) return real(destino, opciones);
  const id = url.slice(RUTA.length);
  if (id.startsWith('CAIDA')) throw new TypeError('fetch failed');
  const partes = /^(?:(USD)-)?([A-Z]+)_(\d+)_(.+)$/.exec(id);
  if (!partes) return new Response('{}', { status: 404 });
  const [, moneda = 'COP', status, centavos, reference] = partes;
  return Response.json({
    data: { id, reference, status, amount_in_cents: Number(centavos), currency: moneda },
  });
};
