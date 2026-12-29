import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { estados } from './apoyo-habitaciones';
import { enSede, limpiarLlegadas, sinFuga } from './apoyo-llegadas';
import { abrirConPin, limpiarPines, personaConPin } from './apoyo-pin';
import { despedir, recepcionistas, reservar } from './apoyo-reservas';
import { paraHoy, recibir } from './apoyo-sin-reserva';
import { usarIpsDesde } from './cliente';

/** Recibir sin reserva (#103) no da otras veinte ventas: el tope es uno para las dos rutas. */
const { hotelA } = inject('entorno');
let luis: Awaited<ReturnType<typeof personaConPin>>;
let pin: { readonly token: string };

usarIpsDesde(47872);
beforeAll(async () => {
  await limpiarPines();
  await limpiarLlegadas();
  const caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
  pin = await abrirConPin(caja.cookie, luis);
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarLlegadas();
});

it('vender y recibir comparten los 20 por minuto, con PIN, contraseña y otra red', async () => {
  const suClave = luis.sesion.token;
  const [otra] = await recepcionistas(1);
  const intentos = (tokens: readonly string[]) =>
    Promise.all(
      Array.from({ length: 30 }, (_, i) => {
        const llamar = enSede(tokens[i % tokens.length]!);
        return Math.floor(i / 2) % 2 ? recibir(llamar, {}) : reservar(llamar, {});
      }),
    );
  const suyas = await intentos([otra!.token]);
  expect(estados(suyas)).toEqual({ 400: 20, 429: 10 });
  for (const r of suyas.filter((x) => x.estado === 429)) {
    sinFuga(r, 429, 'tope');
    expect(r.json?.codigo).toBe('solicitud.limite_cuenta');
  }
  for (const ruta of [recibir, reservar])
    sinFuga(await ruta(enSede(otra!.token), {}), 429, 'agotado en las dos');
  const mezcladas = estados(await intentos([pin.token, suClave]));
  expect(mezcladas).toEqual({ 400: 20, 429: 10 });
  // Mirar las libres tiene su propio tope.
  sinFuga(await paraHoy(enSede(otra!.token)), 200, 'mirar sigue');
  const vistas = await Promise.all(Array.from({ length: 69 }, () => paraHoy(enSede(otra!.token))));
  expect(estados(vistas)).toEqual({ 200: 59, 429: 10 });
});
