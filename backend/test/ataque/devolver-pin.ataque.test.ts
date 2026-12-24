import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { administradoras, quitarAdministradoras } from './apoyo-anular';
import { cancelar, condiciones } from './apoyo-cambios';
import {
  aFavor,
  devolucion,
  devolver,
  devueltas,
  niega,
  rutaDevolver,
  sinFuga,
} from './apoyo-devolver';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { desdeHoy, limpiarFolios, pagar, sinAnotar } from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { conToken, enVenta } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Devolver desde un equipo compartido con PIN (#236, ADR-0029 punto 3): nunca, ni con trucos de ruta. */
const { hotelA } = inject('entorno');
const CON_CLAVE = 'cuenta.requiere_contrasena';
let luis: Persona;
let token: string;
let conPin: Llamar;
let conClave: Llamar;
let tipoId: string;

usarIpsDesde(26880);
beforeAll(async () => {
  await limpiarPines();
  await limpiarFolios();
  const dueno = await como('dueno');
  await condiciones(dueno, { diasCancelacionGratis: 7 });
  ({ tipoId } = await enVenta(dueno, 4));
  const caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
  ({ token } = await abrirConPin(caja.cookie, luis));
  conPin = conToken(token, hotelA.sedeId);
  conClave = (await administradoras(1))[0]!.llamar;
});
afterAll(async () => {
  await quitarAdministradoras();
  await limpiarPines();
  await limpiarFolios();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
});

it('buena, mala, repetida o de una reserva inventada: pide la contraseña y no dice nada más', async () => {
  const { id } = await aFavor(conClave, tipoId);
  const ya = devolucion({ monto: '1000.00' });
  sinFuga(await devolver(conClave, id, ya), 200, 'con contraseña');
  await sinAnotar(async () => {
    const buena = devolucion({ aFavorVisto: '191000.00', monto: '191000.00' });
    for (const cuerpo of [buena, ya, devolucion(), {}])
      niega(await devolver(conPin, id, cuerpo), 403, CON_CLAVE);
    niega(await devolver(conPin, randomUUID()), 403, CON_CLAVE);
  });
});

it('ni la que él mismo dejó a favor al cancelar con su PIN', async () => {
  const id = await desdeHoy(conPin, tipoId);
  sinFuga(await pagar(conClave, id), 200, 'pagar');
  sinFuga(await cancelar(conPin, id, '48000.00'), 200, 'cancelar con PIN');
  niega(await devolver(conPin, id), 403, CON_CLAVE);
  expect(await devueltas(id)).toEqual([0, 0, 0, 0]);
});

it('con otra forma de escribir la ruta tampoco', async () => {
  const { id } = await aFavor(conClave, tipoId);
  const ruta = rutaDevolver(id);
  await sinAnotar(async () => {
    for (const otra of [
      ...[`${ruta}/`, `${ruta}?x=1`, ruta.replace('devoluciones', 'DEVOLUCIONES')],
      ...[ruta.replace('/devoluciones', '//devoluciones'), ruta.replace('devol', '%64evol')],
      ...['/../', '%2f..%2f'].map((x) =>
        ruta.replace('/devoluciones', `/consumos${x}devoluciones`),
      ),
    ]) {
      const r = await pedir('POST', otra, {
        cuerpo: devolucion(),
        cabeceras: { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId },
        desde: ipNueva(),
      });
      expect([403, 404], `${otra}: ${r.texto}`).toContain(r.estado);
    }
  });
});
