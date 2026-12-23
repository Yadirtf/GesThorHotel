import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { anulaciones, anular, conMovimientos, niega, rutaAnular, sinFuga } from './apoyo-anular';
import { entrarCon, marcado } from './apoyo-dispositivos';
import { cargar, consumo, desdeHoy, limpiarFolios, sinAnotar } from './apoyo-folios';
import type { Llamar } from './apoyo-invitaciones';
import { consultar } from './apoyo-habitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { conToken, despedir, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Anular desde un equipo compartido con PIN (#87, ADR-0024 punto 13): nunca, ni lo que uno mismo cargó. */
const { hotelA } = inject('entorno');
const CON_CLAVE = 'cuenta.requiere_contrasena';
let luis: Persona;
let token: string;
let conPin: Llamar;
let conClave: Llamar;
let id: string;
let m: Awaited<ReturnType<typeof conMovimientos>>;

usarIpsDesde(5632);
beforeAll(async () => {
  await limpiarPines();
  await limpiarFolios();
  const { tipoId } = await enVenta(await como('dueno'), 3);
  const caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
  ({ token } = await abrirConPin(caja.cookie, luis));
  conPin = conToken(token, hotelA.sedeId);
  conClave = (await recepcionistas(1))[0]!.llamar;
  id = await desdeHoy(conClave, tipoId);
  m = await conMovimientos(conClave, id);
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarFolios();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
});

it('bueno, malo, inventado o ya anulado: siempre pide la contraseña y no dice nada más', async () => {
  const suyo = consumo();
  sinFuga(await cargar(conPin, id, suyo), 200, 'cargar con PIN');
  sinFuga(await anular(conClave, id, 'consumos', m.consumos), 200, 'con contraseña');
  await sinAnotar(async () => {
    for (const cuerpo of [{ motivo: 'repetido' }, {}])
      for (const tipo of ['consumos', 'pagos'] as const)
        for (const mov of [suyo.movimientoId, m[tipo], randomUUID(), 'x'])
          niega(await anular(conPin, id, tipo, mov, cuerpo), 403, CON_CLAVE);
    niega(await anular(conPin, randomUUID(), 'consumos', m.consumos), 403, CON_CLAVE);
  });
  sinFuga(await anular(conClave, id, 'consumos', suyo.movimientoId), 200, 'el suyo con contraseña');
  expect(await anulaciones(id)).toEqual([2, 2]);
});

it('con otra forma de escribir la ruta tampoco, ni un consumo negativo', () =>
  sinAnotar(async () => {
    const ruta = rutaAnular(id, 'pagos', m.pagos);
    for (const otra of [
      ...[`${ruta}/`, ruta.replace('pagos', 'PAGOS'), ruta.replace('anulacion', 'ANULACION')],
      ...[ruta.replace('/pagos', '//pagos'), ruta.replace('/pagos', '/consumos/../pagos')],
      ...[`${ruta}?x=1`, ruta.replace('anulacion', '%61nulacion')],
    ]) {
      const r = await pedir('POST', otra, {
        cuerpo: { motivo: 'repetido' },
        cabeceras: { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId },
        desde: ipNueva(),
      });
      expect([403, 404], `${otra}: ${r.texto}`).toContain(r.estado);
    }
    for (const extra of [{ monto: '-5000.00' }, { anulaId: m.consumos }, { anulacion: {} }])
      sinFuga(await cargar(conPin, id, consumo(extra)), 400, JSON.stringify(extra));
  }));
