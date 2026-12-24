import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  abrir,
  CAJA,
  cerrada,
  cerrar,
  conCaja,
  listar,
  mia,
  niega,
  sinTocarCajas,
  TURNOS,
  uno,
} from './apoyo-caja';
import { limpiarFolios } from './apoyo-folios';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { conToken } from './apoyo-reservas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** La caja desde un equipo compartido con PIN (#97, ADR-0030 punto 7): nunca, ni la propia. */
const { hotelA } = inject('entorno');
const CON_CLAVE = 'cuenta.requiere_contrasena';
let luis: Persona;
let token: string;
let conPin: Llamar;
let conClave: Llamar;
let suya: string;

usarIpsDesde(28672);
beforeAll(async () => {
  await limpiarPines();
  await limpiarFolios();
  const equipo = await marcado((await entrarCon(hotelA)).token);
  const nueva = await personaConPin();
  luis = nueva;
  conClave = conToken(nueva.sesion.token, hotelA.sedeId);
  suya = await conCaja(conClave);
  ({ token } = await abrirConPin(equipo.cookie, luis));
  conPin = conToken(token, hotelA.sedeId);
});
afterAll(async () => {
  await limpiarPines();
  await limpiarFolios();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
});

it('ni ver, ni listar, ni abrir, ni cerrar: pide la contraseña y no dice nada más', () =>
  sinTocarCajas(async () => {
    for (const id of [suya, randomUUID()])
      for (const r of [
        ...[await mia(conPin), await listar(conPin, 'abiertas'), await uno(conPin, id)],
        ...[await abrir(conPin, id), await cerrar(conPin, id), await cerrar(conPin, id, null)],
      ])
        niega(r, 403, CON_CLAVE);
  }));

it('con trucos de ruta o de método tampoco', () =>
  sinTocarCajas(async () => {
    for (const [metodo, ruta] of [
      ['GET', `${CAJA}/`],
      ['HEAD', CAJA],
      ['GET', '/api/v1/CAJA'],
      ['GET', '/api/v1//caja'],
      ['GET', '/api/v1/reservas/../caja'],
      ['POST', `${TURNOS}/`],
      ['POST', `${TURNOS}/${suya}/CIERRE`],
      ['POST', `${TURNOS}/${suya}%2fcierre`],
      ['GET', `${TURNOS}/${suya}?metodo=contrasena`],
    ] as const) {
      const r = await pedir(metodo, ruta, {
        ...(metodo === 'POST' ? { cuerpo: { turnoId: randomUUID(), base: '0.00' } } : {}),
        cabeceras: {
          ...{ Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId },
          'X-HTTP-Method-Override': 'POST',
        },
        desde: ipNueva(),
      });
      expect([403, 404], `${metodo} ${ruta}: ${r.texto}`).toContain(r.estado);
      expect(r.texto).not.toContain('50000');
    }
  }));

it('con su contraseña, la misma persona sí la cierra', async () => {
  expect(cerrada(await cerrar(conClave, suya))).toBe(true);
});
