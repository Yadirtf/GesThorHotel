import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  cookiePuesta,
  DISPOSITIVOS,
  entrarCon,
  fotoDispositivos,
  FUGA_DISPOSITIVOS,
  limpiarDispositivos,
  marcar,
  nombreNuevo,
  type Sesion,
  yo,
} from './apoyo-dispositivos';
import { limpio } from './apoyo-habitaciones';
import { restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Marcar un dispositivo compartido (#203) desde otro sitio o con un cuerpo hostil. */
const { hotelA, hotelB } = inject('entorno');
let duenoA: Sesion;

usarIpsDesde(30);
beforeAll(async () => {
  await limpiarDispositivos();
  await restaurarHoteles();
  duenoA = await entrarCon(hotelA);
});
afterAll(limpiarDispositivos);

function negado(r: Respuesta, estado: number, muestra: string): void {
  limpio(r, estado, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_DISPOSITIVOS);
  expect(cookiePuesta(r), muestra).toBeUndefined();
}
async function intacta(trabajo: () => Promise<void>): Promise<void> {
  const antes = await fotoDispositivos();
  await trabajo();
  expect(await fotoDispositivos()).toEqual(antes);
}

describe('dispositivos: origen y cuerpo', () => {
  it('marcar exige el origen exacto y la marca anti-CSRF: 403 sin cookie', () =>
    intacta(async () => {
      const { origen } = inject('entorno');
      const malas: Record<string, string>[] = [
        {},
        { Origin: origen },
        { 'X-Gesthor-Csrf': '1' },
        { Origin: 'https://malo.test', 'X-Gesthor-Csrf': '1' },
        { Origin: `${origen}.malo.test`, 'X-Gesthor-Csrf': '1' },
        { Origin: origen.replace('https', 'http'), 'X-Gesthor-Csrf': '1' },
        { Origin: 'null', 'X-Gesthor-Csrf': '1' },
        { Origin: origen, 'X-Gesthor-Csrf': 'true' },
        { Referer: `${origen}/`, 'X-Gesthor-Csrf': '1' },
      ];
      for (const cabeceras of malas) {
        const r = await marcar({ token: duenoA.token, cabeceras });
        negado(r, 403, JSON.stringify(cabeceras));
      }
    }));

  it('campos de más, tipos cambiados o JSON roto: 400 y nada guardado', () =>
    intacta(async () => {
      const nombre = nombreNuevo();
      const cuerpos: unknown[] = [
        ...['empresaId', 'sedeId', 'id', 'token', 'venceEn', 'constructor'].map((campo) => ({
          nombre,
          [campo]: hotelB.empresaId,
        })),
        ...[null, 7, true, [nombre], { a: 1 }, 'x'.repeat(501)].map((n) => ({ nombre: n })),
        [],
        [{ nombre }],
      ];
      for (const cuerpo of cuerpos)
        negado(
          await marcar({ token: duenoA.token, cuerpo }),
          400,
          JSON.stringify(cuerpo).slice(0, 80),
        );
      const cabeceras = {
        ...deLaApp(),
        Authorization: `Bearer ${duenoA.token}`,
        'X-Gesthor-Sede': hotelA.sedeId,
      };
      for (const crudo of ['{"nombre":', `{"nombre":"${nombre}","__proto__":{"sedeId":"x"}}`, '""'])
        negado(
          await pedir('POST', DISPOSITIVOS, { crudo, cabeceras, desde: ipNueva() }),
          400,
          crudo,
        );
      const enorme = JSON.stringify({ nombre: 'x'.repeat(2_000_000) });
      negado(
        await pedir('POST', DISPOSITIVOS, { crudo: enorme, cabeceras, desde: ipNueva() }),
        413,
        'enorme',
      );
      expect((await yo(duenoA.token)).estado).toBe(200);
    }));
});
