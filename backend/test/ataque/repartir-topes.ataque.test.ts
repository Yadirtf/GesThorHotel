import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { anular } from './apoyo-anular';
import { conHoy, movimientosDe } from './apoyo-auditoria';
import { entrarCon, marcado } from './apoyo-dispositivos';
import {
  cargar,
  desdeHoy,
  limpiarFolios,
  niega,
  pagar,
  pago,
  sinAnotar,
  sinFuga,
  ver,
} from './apoyo-folios';
import { consultar, estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { consumido, enviar, repartida, repartir, reparto, rutaReparto } from './apoyo-repartos';
import { conToken, despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Dividir desde un equipo con PIN, a ráfagas o hasta el tope de versiones (#96), y qué se ve en la actividad. */
const { hotelA } = inject('entorno');
const CON_CLAVE = 'cuenta.requiere_contrasena';
let luis: Persona;
let token: string;
let conPin: Llamar;
let personal: Empleado[];
let id: string;
let agua: string;
let tipoId: string;

usarIpsDesde(24832);
beforeAll(async () => {
  await limpiarPines();
  await limpiarFolios();
  ({ tipoId } = await enVenta(await como('dueno'), 4));
  const caja = await marcado((await entrarCon(hotelA)).token);
  luis = await personaConPin();
  ({ token } = await abrirConPin(caja.cookie, luis));
  conPin = conToken(token, hotelA.sedeId);
  personal = await recepcionistas(4);
  id = await desdeHoy(personal[0]!.llamar, tipoId);
  agua = await consumido(personal[0]!.llamar, id);
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarFolios();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
});

describe('con PIN', () => {
  it('bueno, malo, repetido o inventado: pide la contraseña y no dice nada más', () =>
    sinAnotar(async () => {
      for (const cuerpo of [reparto(0, [agua, 0, 100]), reparto(0, [null, 100]), {}])
        for (const cual of [id, randomUUID(), 'x'])
          niega(await enviar(conPin, cual, cuerpo), 403, CON_CLAVE);
      niega(await pagar(conPin, id, pago({ cuenta: 2 })), 403, CON_CLAVE);
      const ruta = rutaReparto(id);
      for (const otra of [
        ...[`${ruta}/`, ruta.replace('repartos', 'REPARTOS'), ruta.replace('/rep', '//rep')],
        ...[ruta.replace('/rep', '/consumos/../rep'), ruta.replace('repartos', '%72epartos')],
      ]) {
        const r = await pedir('POST', otra, {
          cuerpo: reparto(0, [agua, 0, 100]),
          cabeceras: { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId },
          desde: ipNueva(),
        });
        expect([403, 404], `${otra}: ${r.texto}`).toContain(r.estado);
      }
    }));

  it('ve la cuenta dividida, y un consumo suyo entra a la 1', async () => {
    await repartida(personal[0]!.llamar, id, 0, [null, 0, 100]);
    sinFuga(await ver(conPin, id), 200, 'ver');
    const r = await cargar(conPin, id);
    sinFuga(r, 200, 'consumo');
    expect(r.json?.cuentas).toEqual([
      { numero: 1, saldo: '10000.00', factura: null },
      { numero: 2, saldo: '240000.00', factura: null },
    ]);
  });
});

it('20 por minuto por persona, aunque cambie de red: lo rechazado cuenta y otra persona sigue', () =>
  sinAnotar(async () => {
    const [, abusa, otra] = personal as [Empleado, Empleado, Empleado];
    const rs: Respuesta[] = [];
    for (let i = 0; i < 4; i += 1) {
      const llamar = conToken(abusa.token, hotelA.sedeId);
      rs.push(...(await Promise.all(Array.from({ length: 10 }, () => enviar(llamar, id, {})))));
    }
    expect(estados(rs)).toEqual({ 400: 20, 429: 20 });
    niega(
      rs.find((r) => r.estado === 429)!,
      429,
      'solicitud.limite_cuenta',
    );
    sinFuga(await repartir(abusa.llamar, id, 1, [null, 100]), 429, 'uno bueno tampoco');
    sinFuga(await enviar(otra.llamar, id, {}), 400, 'otra persona');
  }));

it('con las doscientas versiones usadas y cuarenta consumos: se ve y ya no cabe otra', async () => {
  const { llamar } = personal[3]!;
  const llena = await desdeHoy(llamar, tipoId);
  const { empresaId, sedeId } = hotelA;
  await consultar(
    `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto)
     SELECT $1, $2, gen_random_uuid(), $3, 'consumo', 1, 'Relleno' FROM generate_series(1, 40)`,
    [empresaId, sedeId, llena],
  );
  await consultar(
    `INSERT INTO repartos_folio (empresa_id, sede_id, reserva_id, version, consumo_id, porcentajes)
     SELECT m.empresa_id, m.sede_id, m.reserva_id, v, m.id, '{50,50,0,0,0}'
       FROM movimientos_folio m, generate_series(1, 200) v WHERE m.reserva_id = $1`,
    [llena],
  );
  const r = await ver(llamar, llena);
  sinFuga(r, 200, 'ver');
  expect(r.json?.versionReparto).toBe(200);
  niega(await repartir(llamar, llena, 200, [null, 0, 100]), 409, 'folio.reparto_tope');
});

it('anular el único consumo de la 2: sus porcentajes siguen sumando 100, o la app no puede leer la cuenta', async () => {
  const { llamar } = personal[3]!;
  const una = await desdeHoy(llamar, tipoId);
  const jugo = await consumido(llamar, una);
  await repartida(llamar, una, 0, [jugo, 0, 100]);
  sinFuga(await anular(llamar, una, 'consumos', jugo), 200, 'anular');
  const r = await ver(llamar, una);
  sinFuga(r, 200, 'ver');
  const { movimientos } = r.json as { movimientos: { porcentajes: number[] }[] };
  expect(movimientos).toHaveLength(2);
  for (const { porcentajes } of movimientos)
    expect(
      porcentajes.reduce((a, b) => a + b, 0),
      JSON.stringify(porcentajes),
    ).toBe(100);
});

it('la actividad dice que se dividió y cómo quedó el hospedaje, sin conceptos', async () => {
  const r = await (await como('dueno'))('GET', conHoy());
  sinFuga(r, 200, 'actividad');
  const [uno] = movimientosDe(r).filter(
    ({ tipo, autor }) =>
      tipo === 'folios.cuenta-repartida' && autor?.miembroId === personal[0]!.miembroId,
  );
  expect(uno).toMatchObject({ detalle: { huespedId: null } });
  expect(JSON.stringify(uno)).toMatch(/pagaHospedaje.*0-100/);
  expect(r.texto).not.toMatch(/Relleno|Agua/);
});
