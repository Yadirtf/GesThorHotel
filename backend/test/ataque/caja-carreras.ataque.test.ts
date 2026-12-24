import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { administradoras, anular, quitarAdministradoras } from './apoyo-anular';
import {
  abrir,
  cajaDe,
  cerrada,
  cerrar,
  conCaja,
  conteo,
  explicada,
  guardada,
  mia,
  niega,
  sinFuga,
  uno,
  YA_CERRADA,
} from './apoyo-caja';
import { atacadas } from './apoyo-cambios';
import { limpiarFolios, desdeHoy, pagarSinAbrir as pagar, pago } from './apoyo-folios';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Abrir, cerrar, cobrar y anular a la vez (#97): una sola caja, un solo cierre y ni un peso fuera del arqueo. */
const marca = registroDesde().length;
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
let personal: Empleado[];
let jefa: Empleado;
let tipoId: string;

usarIpsDesde(27904);
beforeAll(async () => {
  await limpiarFolios();
  ({ tipoId } = await enVenta(await como('dueno'), 20));
  personal = await recepcionistas(9);
  jefa = (await administradoras(1))[0]!;
});
afterAll(async () => {
  await despedir();
  await quitarAdministradoras();
  await limpiarFolios();
});

const abiertasDe = async (cuentaId: string) =>
  (
    await consultar<{ id: string }>(
      'SELECT id FROM turnos_caja WHERE abierto_por = $1 AND cerrado_en IS NULL',
      [cuentaId],
    )
  ).map((t) => t.id);

it('ocho aperturas distintas a la vez: una caja y un evento; el mismo id: todas 200', async () => {
  const [ana, bea] = personal as [Empleado, Empleado];
  const rs = await Promise.all(veces(8, () => abrir(ana.llamar, randomUUID())));
  expect(estados(rs)).toEqual({ 200: 1, 409: 7 });
  for (const r of rs.filter((x) => x.estado !== 200)) niega(r, 409, 'caja.ya_abierta');
  const deAna = await abiertasDe(ana.cuentaId);
  expect(deAna).toHaveLength(1);
  expect((await guardada(deAna[0]!))?.eventos).toEqual(['abierta']);

  const id = randomUUID();
  const mismas = await Promise.all(veces(8, () => abrir(bea.llamar, id)));
  expect(estados(mismas)).toEqual({ 200: 8 });
  expect(await abiertasDe(bea.cuentaId)).toEqual([id]);
  expect((await guardada(id))?.eventos).toEqual(['abierta']);
});

it('dos personas con el mismo id a la vez: la caja es de una sola', async () => {
  const [eva, luz] = personal.slice(2) as [Empleado, Empleado];
  const id = randomUUID();
  const rs = await Promise.all([abrir(eva.llamar, id), abrir(luz.llamar, id)]);
  expect(estados(rs)).toEqual({ 200: 1, 409: 1 });
  niega(
    rs.find((r) => r.estado === 409)!,
    409,
    'caja.id_en_uso',
  );
  const vistas = await Promise.all([eva, luz].map(async (p) => (await mia(p.llamar)).json));
  expect(vistas.filter((v) => v?.abierta)).toHaveLength(1);
});

it('ocho cierres iguales: un arqueo y un evento; con conteos distintos, gana uno', async () => {
  const [rosa, sol] = personal.slice(4) as [Empleado, Empleado];
  const una = await conCaja(rosa.llamar);
  const iguales = await Promise.all(veces(8, () => cerrar(rosa.llamar, una)));
  expect(iguales.every(cerrada)).toBe(true);
  expect(new Set(iguales.map((r) => r.texto)).size).toBe(1);
  const g = await guardada(una);
  expect([g?.arqueo.length, g?.eventos]).toEqual([4, ['abierta', 'cerrada']]);

  const otra = await conCaja(sol.llamar);
  const sobra = (i: number) => [
    ...[otra, conteo({ efectivo: `${50_001 + i}.00` })],
    [explicada('efectivo', `${1 + i}.00`)],
  ];
  const rs = await Promise.all(
    veces(8, (i) => {
      const [id, contado, diferencias] = sobra(i) as [string, unknown, unknown];
      return cerrar(i % 2 ? sol.llamar : jefa.llamar, id, contado, diferencias);
    }),
  );
  expect(estados(rs)).toEqual({ 200: 1, 409: 7 });
  for (const r of rs.filter((x) => x.estado !== 200)) niega(r, 409, YA_CERRADA);
  expect(await guardada(otra)).toMatchObject({ eventos: ['abierta', 'cerrada'] });
});

it('cerrar a la vez que entra un pago: lo recibido está en el arqueo o no entró', async () => {
  const quien = personal[6]!;
  for (let i = 0; i < 6; i += 1) {
    const reserva = await desdeHoy(quien.llamar, tipoId);
    const id = await conCaja(quien.llamar);
    const p = pago({ monto: '7000.00' });
    const [c, cobro] = await Promise.all([
      esperar(i % 2 ? 5 : 0).then(() => cerrar(quien.llamar, id)),
      esperar(i % 2 ? 0 : 5).then(() => pagar(quien.llamar, reserva, p)),
    ]);
    sinFuga(c, 200, 'cerrar');
    if (cerrada(c)) {
      niega(cobro, 409, 'folio.caja_cerrada');
      continue;
    }
    sinFuga(cobro, 200, 'pagar');
    expect(await cajaDe(p.movimientoId)).toBe(id);
    expect(c.json?.diferencias).toEqual([{ medio: 'efectivo', valor: '-7000.00' }]);
    sinFuga(await cerrar(jefa.llamar, id, conteo({ efectivo: '57000.00' })), 200, 'cerrar bien');
  }
});

it('cerrar a la vez que se anula: el arqueo más lo anulado después siempre es lo que suma', async () => {
  for (let i = 0; i < 6; i += 1) {
    // Entre dos: cada vuelta puede cerrar dos veces, y el tope es por cuenta.
    const quien = personal[7 + (i % 2)]!;
    const reserva = await desdeHoy(quien.llamar, tipoId);
    const id = await conCaja(quien.llamar);
    const p = pago({ monto: '7000.00' });
    sinFuga(await pagar(quien.llamar, reserva, p), 200, 'pagar');
    const con = conteo({ efectivo: '57000.00' });
    const [c, a] = await Promise.all([
      esperar(i % 2 ? 5 : 0).then(() => cerrar(quien.llamar, id, con)),
      esperar(i % 2 ? 0 : 5).then(() => anular(jefa.llamar, reserva, 'pagos', p.movimientoId)),
    ]);
    sinFuga(c, 200, 'cerrar');
    sinFuga(a, 200, 'anular');
    expect(await cajaDe(p.movimientoId, 'anula_id')).toBe(id);
    if (!cerrada(c)) {
      expect(c.json?.diferencias).toEqual([{ medio: 'efectivo', valor: '7000.00' }]);
      sinFuga(await cerrar(quien.llamar, id), 200, 'cerrar bien');
    }
    const { arqueo } = (await uno(quien.llamar, id)).json?.cierre as { arqueo: object[] };
    expect(arqueo[0]).toMatchObject(
      cerrada(c)
        ? { esperado: '57000.00', contado: '57000.00', anuladoDespues: '-7000.00' }
        : { esperado: '50000.00', contado: '50000.00', anuladoDespues: '0.00' },
    );
  }
});

it('ninguna carrera dejó cajas a medias ni errores del servidor', async () => {
  const [r] = await consultar<{ n: number }>(
    `SELECT count(*)::int AS n FROM turnos_caja t WHERE empresa_id = ANY($1) AND (cerrado_en IS NOT NULL) <>
       ((SELECT count(*) FROM arqueos_caja a WHERE a.empresa_id = t.empresa_id AND a.turno_id = t.id) = 4)`,
    [atacadas()],
  );
  expect(r!.n).toBe(0);
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)|deadlock|40P01/);
});
