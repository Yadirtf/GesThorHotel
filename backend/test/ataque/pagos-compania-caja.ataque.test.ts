import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { cerrada, cerrar, conCaja, conteo, guardada, sinFuga, uno } from './apoyo-caja';
import { comoRol } from './apoyo-disponibilidad';
import { registroDesde } from './apoyo-habitaciones';
import {
  ANOTAR,
  deudaEn,
  deudora,
  inversoDe,
  pagoDe,
  pagosDe,
  retenido,
  sostenida,
} from './apoyo-pagos-compania';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados, conRoles, hotelListo } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Lo que paga una empresa entra a la caja de quien lo recibe (#101, ADR-0034): ni un peso fuera del arqueo. */
const { empresaId, sedeId: centro, sedeSinRol: playa } = inject('entorno').hotelA;
const marca = registroDesde().length;
type Quien = Awaited<ReturnType<typeof conRoles>>;
let personal: Quien[];
let aqui: string;
let alla: string;
const de = (quien: Quien, activa = centro) => ({ empresaId, activa, usuario: quien.cuentaId });
const anotar = (quien: Quien, compania: string, cambios = {}) =>
  comoRol(de(quien), (c) => c.query(ANOTAR, pagoDe(compania, cambios))).then(
    () => 'ok',
    (e: { constraint?: string; code?: string }) => e.constraint ?? e.code!,
  );
/** Como lo hará la ruta: primero el turno de folios de la sede. */
const TURNO = 'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))';

usarIpsDesde(37120);
beforeAll(async () => {
  await limpiarTraslados();
  personal = [];
  for (let i = 0; i < 7; i += 1) personal.push(await conRoles('recepcion', 'recepcion'));
  aqui = await (await hotelListo(await como('dueno'), 1)).reservada(personal[0]!.llamar);
  const h = await hotelListo(await como('dueno', 'hotelA', playa), 1);
  alla = await h.reservada(personal[0]!.enOtra);
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

it('sin caja, con la de otra sede, con la de otra persona o ya cerrada: no se recibe dinero', async () => {
  const [ana, bea] = personal as [Quien, Quien];
  const empresa = await deudora(aqui, '5000');
  expect(await anotar(ana, empresa)).toBe('pagos_compania_sin_caja');
  await conCaja(ana.enOtra);
  await conCaja(bea.llamar);
  expect(await anotar(ana, empresa)).toBe('pagos_compania_sin_caja');
  const suya = await conCaja(ana.llamar);
  expect(await anotar(ana, empresa)).toBe('ok');
  expect((await pagosDe(empresa)).map((p) => p.turno_id)).toEqual([suya]);
  expect(cerrada(await cerrar(ana.llamar, suya, conteo({ efectivo: '51000.00' })))).toBe(true);
  expect(await anotar(ana, empresa)).toBe('pagos_compania_sin_caja');
  // Retener no mueve dinero: no pide caja.
  expect(await anotar(ana, empresa, retenido({ monto: '500' }))).toBe('ok');
  expect(await deudaEn(empresa, centro)).toBe(3500);
});

it('el arqueo suma cada medio, no lo retenido, y lo de otra sede queda en la suya', async () => {
  const quien = personal[2]!;
  const [empresa, id] = [await deudora(aqui, '900000'), randomUUID()];
  const enPlaya = await deudora(alla, '900000');
  const [caja, otra] = [await conCaja(quien.llamar), await conCaja(quien.enOtra)];
  await anotar(quien, empresa, { id, monto: '7000' });
  await anotar(quien, empresa, { monto: '20000', medio: 'transferencia' });
  await anotar(quien, empresa, { monto: '300', medio: 'nequi' });
  await anotar(quien, empresa, retenido({ monto: '5000' }));
  await comoRol(de(quien, playa), (c) =>
    c.query(ANOTAR, pagoDe(enPlaya, { sede: playa, monto: '44', medio: 'tarjeta' })),
  );
  const r = await cerrar(quien.llamar, caja);
  sinFuga(r, 200, 'cerrar');
  expect(r.json?.diferencias).toEqual([
    { medio: 'efectivo', valor: '-7000.00' },
    { medio: 'nequi', valor: '-300.00' },
    { medio: 'transferencia', valor: '-20000.00' },
  ]);
  expect(r.texto).not.toMatch(/compania|razonSocial|retencion|retefuente/);
  const bien = conteo({ efectivo: '57000.00', nequi: '300.00', transferencia: '20000.00' });
  expect(cerrada(await cerrar(quien.llamar, caja, bien))).toBe(true);
  expect(cerrada(await cerrar(quien.enOtra, otra, conteo({ tarjeta: '44.00' })))).toBe(true);
  // Anularlo después, aun sin caja abierta: el cierre no cambia y dice cuánto se fue.
  expect(await anotar(personal[3]!, empresa, inversoDe(id, '7000'))).toBe('ok');
  const visto = await uno(quien.llamar, caja);
  sinFuga(visto, 200, 'ver');
  const { arqueo } = visto.json?.cierre as { arqueo: object[] };
  expect(arqueo[0]).toMatchObject({ esperado: '57000.00', anuladoDespues: '-7000.00' });
  expect((await guardada(caja))?.arqueo).toContain('efectivo 57000.00 57000.00');
  // Repetir el mismo cierre sigue siendo el mismo cierre.
  expect(cerrada(await cerrar(quien.llamar, caja, bien))).toBe(true);
});

it('cerrar mientras entra un pago con el turno de la sede tomado: espera y lo cuenta', async () => {
  const quien = personal[3]!;
  const empresa = await deudora(aqui, '9000');
  const caja = await conCaja(quien.llamar);
  const paga = sostenida(de(quien), async (c) => {
    await c.query(TURNO, [`folios:${empresaId}:${centro}`]);
    await c.query(ANOTAR, pagoDe(empresa));
  });
  await paga.escrito;
  const cierra = cerrar(quien.llamar, caja);
  expect(await Promise.race([cierra, esperar(300, 'espera')])).toBe('espera');
  paga.soltar();
  expect(await paga.fin).toBeNull();
  const r = await cierra;
  sinFuga(r, 200, 'cerrar');
  expect(r.json?.diferencias).toEqual([{ medio: 'efectivo', valor: '-1000.00' }]);
  expect(cerrada(await cerrar(quien.llamar, caja, conteo({ efectivo: '51000.00' })))).toBe(true);
});

it('las dos sueltas, en cualquier orden: el pago está en el arqueo o no entró', async () => {
  const empresa = await deudora(aqui, '90000');
  for (let i = 0; i < 6; i += 1) {
    // Entre dos: el tope de cerrar es por cuenta.
    const quien = personal[4 + (i % 2)]!;
    const [caja, id] = [await conCaja(quien.llamar), randomUUID()];
    const [r, pago] = await Promise.all([
      esperar(i % 2 ? i * 3 : 0).then(() => cerrar(quien.llamar, caja)),
      esperar(i % 2 ? 0 : i * 3).then(() =>
        comoRol(de(quien), async (c) => {
          await c.query(TURNO, [`folios:${empresaId}:${centro}`]);
          await c.query(ANOTAR, pagoDe(empresa, { id }));
          return 'ok';
        }).catch((e: { constraint?: string }) => e.constraint),
      ),
    ]);
    sinFuga(r, 200, 'cerrar');
    expect(pago).toBe(cerrada(r) ? 'pagos_compania_sin_caja' : 'ok');
    if (cerrada(r)) continue;
    expect((await pagosDe(empresa)).find((p) => p.id === id)?.turno_id).toBe(caja);
    expect(cerrada(await cerrar(quien.llamar, caja, conteo({ efectivo: '51000.00' })))).toBe(true);
  }
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"level":(50|60)|"estado":500/);
});
