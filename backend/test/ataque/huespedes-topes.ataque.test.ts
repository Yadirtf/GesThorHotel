import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { estados, limpio } from './apoyo-habitaciones';
import {
  buscar,
  cedula,
  eventosDeFicha,
  ficha,
  HUESPEDES,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  ruta,
} from './apoyo-huespedes';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Enumerar documentos (#72): los topes son por cuenta, no por red. Solo recepción del hotel B los agota. */
let leido: Leido;

usarIpsDesde(126);
beforeAll(async () => {
  await limpiarHuespedes();
  leido = await ponerContacto('hotelB');
});
afterAll(limpiarHuespedes);

/** Repite cambiando de red cada 10 peticiones, como quien quiere saltarse el límite por IP. */
async function rotando(
  veces: number,
  intento: (llamar: Awaited<ReturnType<typeof como>>, i: number) => Promise<Respuesta>,
): Promise<Respuesta[]> {
  const rs: Respuesta[] = [];
  for (let i = 0; i < veces; i += 10) {
    const llamar = await como('recepcion', 'hotelB');
    rs.push(...(await Promise.all(Array.from({ length: 10 }, (_, j) => intento(llamar, i + j)))));
  }
  return rs;
}

describe('huéspedes: topes por cuenta', () => {
  it('buscar: 30 por minuto aunque cambie de red, y otra cuenta sigue trabajando', async () => {
    const rs = await rotando(40, (llamar) => buscar(llamar, cedula()));
    expect(estados(rs)).toEqual({ 200: 30, 429: 10 });
    limpio(await buscar(await como('dueno', 'hotelB'), cedula()), 200, 'otra cuenta');
  });

  it('registrar: 30 por minuto, y un 409 también cuenta', async () => {
    const f = await registrar(await como('administrador', 'hotelB'), leido);
    const rs = await rotando(40, (llamar) =>
      llamar('POST', HUESPEDES, ficha(leido, { documento: f.documento })),
    );
    expect(estados(rs)).toEqual({ 409: 30, 429: 10 });
  });

  it('revelar: 60 por hora, con un evento por cada número visto', async () => {
    const f = await registrar(await como('administrador', 'hotelB'), leido);
    const rs = await rotando(70, (llamar) =>
      llamar('POST', ruta(f.huespedId, '/documento/revelar')),
    );
    expect(estados(rs)).toEqual({ 200: 60, 429: 10 });
    const vistos = (await eventosDeFicha(f.huespedId)).filter((e) => e.tipo.endsWith('-revelado'));
    expect(vistos).toHaveLength(60);
  });

  it('corregir no sirve para adivinar documentos sin tope ni evento', async () => {
    // Con una versión vieja, 200 dice «es ese» y 409 «no es»: el final ya lo muestra la ficha.
    const f = await registrar(await como('administrador', 'hotelB'), leido);
    const { numero } = f.documento!;
    const version = 2_147_483_647;
    const rs = await rotando(100, (llamar, i) =>
      llamar('PATCH', ruta(f.huespedId), {
        version,
        documento: { tipo: 'cc', numero: i === 99 ? numero : cedula() },
      }),
    );
    expect(estados(rs)[429] ?? 0, JSON.stringify(estados(rs))).toBeGreaterThan(0);
  });
});
