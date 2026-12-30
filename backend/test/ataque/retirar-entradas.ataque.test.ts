import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sinFuga } from './apoyo-cortesias';
import { sedeExtra } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  bitacora,
  conPago,
  conRegalo,
  cortes,
  duena,
  type Duena,
  limpiar,
  operadora,
  RETIROS,
  retirar,
  retiro,
  vaciar,
} from './apoyo-retirar';
import { ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Lo que una operadora puede torcer al retirar (#112): hoteles cruzados, lo pagado, fechas viejas y cuerpos hostiles. */
let ops: Duena[];
let victima: Duena;
let otra: Duena;
let turno = 0;
/** 20 por hora y cuenta, valga o no el cuerpo. */
const token = (): string => ops[(turno += 1) % ops.length]!.token;
const actor = (): string => ops[0]!.cuentaId;

usarIpsDesde(59_392);
beforeAll(async () => {
  await quitarOperadores();
  ops = [await operadora(), await operadora(), await operadora(), await operadora()];
  [victima, otra] = [await duena(), await duena()];
});
beforeEach(() => Promise.all([vaciar(victima.hotel), vaciar(otra.hotel)]));
afterAll(async () => {
  await limpiar();
});

function esperado(r: Respuesta, estado: number, codigo: string, muestra = codigo): void {
  sinFuga(r, estado, muestra);
  expect(r.json?.codigo, muestra).toBe(codigo);
}

describe('hoteles y sedes cruzados', () => {
  it('la sede de otro hotel, inventada o desactivada, y el hotel inventado: 404 y nada escrito', async () => {
    const vence = await conRegalo(victima.hotel, actor());
    const apagada = await sedeExtra(victima.hotel.empresaId, 'inactiva');
    await conRegalo({ ...victima.hotel, sedeId: apagada }, actor());
    const { empresaId, sedeId } = victima.hotel;
    const antes = await bitacora(victima.hotel);
    for (const [hotelId, sede] of [
      [otra.hotel.empresaId, sedeId],
      [empresaId, otra.hotel.sedeId],
      [empresaId, randomUUID()],
      [empresaId, apagada],
    ] as const)
      esperado(
        await retirar(token(), retiro({ empresaId: hotelId, sedeId: sede }, vence)),
        404,
        'consola.sede_no_encontrada',
      );
    esperado(
      await retirar(token(), retiro({ empresaId: randomUUID(), sedeId }, vence)),
      404,
      'consola.hotel_inexistente',
    );
    expect(await bitacora(victima.hotel)).toEqual(antes);
    expect(await bitacora(otra.hotel)).toEqual([]);
  });

  it('retira solo en la sede pedida: la hermana y el otro hotel siguen igual', async () => {
    const hermana = { ...victima.hotel, sedeId: await sedeExtra(victima.hotel.empresaId) };
    await conRegalo(hermana, actor());
    await conRegalo(otra.hotel, actor());
    const vence = await conRegalo(victima.hotel, actor());
    sinFuga(await retirar(token(), retiro(victima.hotel, vence)), 200, 'control');
    expect((await cortes(victima.hotel)).map((c) => c.sede_id)).toEqual([victima.hotel.sedeId]);
    expect(await cortes(otra.hotel)).toEqual([]);
  });
});

describe('lo pagado y lo que cambió', () => {
  const PRONTO = new Date(Date.now() + 5 * 86_400_000).toISOString();
  const LEJOS = new Date(Date.now() + 90 * 86_400_000).toISOString();

  it('pagado solo, o pagado encima de un regalo: 409 y no se corta', async () => {
    await conPago(victima.hotel, LEJOS);
    esperado(await retirar(token(), retiro(victima.hotel, LEJOS)), 409, 'derecho.pagado');
    const regalo = await conRegalo(victima.hotel, actor());
    for (const vence of [LEJOS, regalo])
      esperado(await retirar(token(), retiro(victima.hotel, vence)), 409, 'derecho.pagado');
    expect(await cortes(victima.hotel)).toEqual([]);
  });

  it('un regalo que alarga lo pagado: corta el regalo y el pago sigue activo', async () => {
    await conPago(victima.hotel, PRONTO);
    const vence = await conRegalo(victima.hotel, actor());
    const r = await retirar(token(), retiro(victima.hotel, vence));
    sinFuga(r, 200, 'regalo sobre pago');
    expect((await cortes(victima.hotel)).map((c) => c.origen)).toEqual(['regalo']);
    expect(r.texto).toContain('"estado":"activo"');
  });

  it('lo que hoy está pagado, tras un regalo ya retirado, no responde «retirado»', async () => {
    const vence = await conRegalo(victima.hotel, actor());
    expect((await retirar(token(), retiro(victima.hotel, vence))).estado).toBe(200);
    await conPago(victima.hotel, LEJOS);
    // Con el vencimiento de lo pagado: no es un reintento, es pedir que se corte el pago.
    esperado(await retirar(token(), retiro(victima.hotel, LEJOS)), 409, 'derecho.pagado');
  });

  it('un vencimiento viejo, de otro o de un milisegundo menos: 409; uno malo entre buenos no corta nada', async () => {
    const viejo = await conRegalo(victima.hotel, actor(), 10);
    const vence = await conRegalo(victima.hotel, actor(), 20);
    const casi = new Date(Date.parse(vence) - 1).toISOString();
    for (const v of [viejo, casi, '1970-01-01T00:00:00Z', '9999-12-31T23:59:59.999Z'])
      esperado(await retirar(token(), retiro(victima.hotel, v)), 409, 'derecho.cambio_entretanto');
    const doble = [vence, viejo].map((venceEn) => ({ modulo: 'servicios', venceEn }));
    esperado(
      await retirar(token(), retiro(victima.hotel, vence, { modulos: doble })),
      409,
      'derecho.cambio_entretanto',
    );
    expect(await cortes(victima.hotel)).toEqual([]);
  });

  it('no deja coja a lavandería, dada o pagada; juntas sí', async () => {
    const vence = await conRegalo(victima.hotel, actor());
    const suyo = await conRegalo(victima.hotel, actor(), 20, { modulo: 'lavanderia' });
    esperado(
      await retirar(token(), retiro(victima.hotel, vence)),
      409,
      'derecho.dependiente_activo',
    );
    const modulos = [
      { modulo: 'servicios', venceEn: vence },
      { modulo: 'lavanderia', venceEn: suyo },
    ];
    sinFuga(await retirar(token(), retiro(victima.hotel, vence, { modulos })), 200, 'juntas');
    expect(await cortes(victima.hotel)).toHaveLength(2);
    const nuevo = await conRegalo(victima.hotel, actor());
    await conPago(victima.hotel, PRONTO, 'lavanderia');
    esperado(
      await retirar(token(), retiro(victima.hotel, nuevo)),
      409,
      'derecho.dependiente_activo',
    );
  });
});

it('campos colados, fechas y módulos raros, motivos vacíos y JSON roto: 4xx limpio y nada escrito', async () => {
  const vence = await conRegalo(victima.hotel, actor());
  const uno = (cambios: object) => ({
    modulos: [{ modulo: 'servicios', venceEn: vence, ...cambios }],
  });
  for (const [cambios, estado] of [
    [{ empresaId: otra.hotel.empresaId }, 400],
    [{ nit: '899999068' }, 400],
    [{ origen: 'suscripcion' }, 400],
    [{ hotelId: [victima.hotel.empresaId] }, 400],
    [{ sedeId: '*' }, 400],
    [uno({ origen: 'suscripcion' }), 400],
    [uno({ venceEn: null }), 400],
    [uno({ venceEn: Date.parse(vence) }), 400],
    [uno({ venceEn: '2027-02-30T05:00:00Z' }), 400],
    [uno({ venceEn: `${vence}'; --` }), 400],
    [uno({ venceEn: '+275760-09-13T00:00:00Z' }), 400],
    [uno({ modulo: 'nucleo' }), 400],
    [uno({ modulo: '__proto__' }), 409],
    [uno({ modulo: 'constructor' }), 409],
    [uno({ modulo: 'servicios\u0000' }), 409],
    [uno({ modulo: "x'); DROP TABLE sedes; --" }), 409],
    [{ modulos: [] }, 400],
    [{ modulos: Array(11).fill({ modulo: 'servicios', venceEn: vence }) }, 400],
    [{ modulos: { modulo: 'servicios', venceEn: vence } }, 400],
    [{ motivo: '' }, 400],
    [{ motivo: ' \t\n\u3000\ufeff' }, 400],
    [{ motivo: 'x'.repeat(501) }, 400],
    [{ motivo: 'a\u0000b' }, 400],
    [{ motivo: 'a\ud800' }, 400],
    [{ motivo: { $ne: null } }, 400],
  ] as const) {
    const r = await retirar(token(), retiro(victima.hotel, vence, cambios));
    sinFuga(r, estado, JSON.stringify(cambios).slice(0, 90));
    expect(r.texto.length).toBeLessThan(2_000);
  }
  for (const crudo of ['{"hotelId":', '[]', 'null', '', `{"motivo":"${'x'.repeat(3_000_000)}"}`]) {
    const cabeceras = { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' };
    const r = await pedir('POST', RETIROS, { crudo, cabeceras, desde: ipNueva() });
    expect([400, 413], crudo.slice(0, 20)).toContain(r.estado);
  }
  expect(await cortes(victima.hotel)).toEqual([]);
});
