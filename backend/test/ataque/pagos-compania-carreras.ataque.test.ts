import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { correr } from './apoyo-cambios';
import { cerrar, conCaja, conteo } from './apoyo-caja';
import { archivar } from './apoyo-companias';
import { comoRol } from './apoyo-disponibilidad';
import { cajasAbiertas } from './apoyo-folios';
import { consultar, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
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
import { despedir, type Empleado } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  limpiarTraslados,
  conRoles,
  deshacerPase,
  fiada,
  hotelListo,
  niega,
  pasada,
  sinFuga,
} from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Pagar y anular mientras otro paga, deshace un traslado, archiva la empresa o apaga la sede (#101, 0056). */
const { empresaId, sedeId: centro, sedeSinRol: playa } = inject('entorno').hotelA;
const marca = registroDesde().length;
let ana: Awaited<ReturnType<typeof conRoles>>;
let jefa: Empleado;
let dueno: Llamar;
let h: Awaited<ReturnType<typeof hotelListo>>;
let aqui: string;
let alla: string;
const enSede = (activa = centro) => ({ empresaId, activa, usuario: ana.cuentaId });
const anotar = (compania: string, cambios = {}) =>
  comoRol(enSede(), (c) => c.query(ANOTAR, pagoDe(compania, cambios))).then(
    () => 'ok',
    (e: { constraint?: string; code?: string }) => e.constraint ?? e.code!,
  );
/** Anota y espera con la transacción abierta. */
const teniendo = (compania: string, cambios = {}, activa = centro) =>
  sostenida(enSede(activa), (c) => c.query(ANOTAR, pagoDe(compania, { sede: activa, ...cambios })));
const cuantos = (rs: readonly string[]) =>
  rs.reduce<Record<string, number>>((n, r) => ({ ...n, [r]: (n[r] ?? 0) + 1 }), {});

usarIpsDesde(36864);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  ana = await conRoles('recepcion', 'recepcion');
  jefa = (await administradoras(1))[0]!;
  h = await hotelListo(dueno, 12);
  aqui = await h.reservada(ana.llamar);
  alla = await (await hotelListo(await como('dueno', 'hotelA', playa), 1)).reservada(ana.enOtra);
  await cajasAbiertas(aqui);
});
afterAll(async () => {
  await consultar("UPDATE sedes SET estado = 'activa' WHERE empresa_id = $1", [empresaId]);
  await despedir();
  await limpiarTraslados();
});

describe('pagos a la vez', () => {
  it('dos que juntos superan la deuda: el segundo espera y no entra; diez, solo los que caben', async () => {
    const empresa = await deudora(aqui, '1000');
    const uno = teniendo(empresa, { monto: '600' });
    await uno.escrito;
    const dos = anotar(empresa, retenido({ monto: '600' }));
    expect(await Promise.race([dos, esperar(200, 'espera')])).toBe('espera');
    uno.soltar();
    expect([await uno.fin, await dos]).toEqual([null, 'companias_saldo_a_favor']);
    const otra = await deudora(aqui, '1000');
    const rs = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        anotar(otra, { monto: '300', medio: i % 2 ? 'nequi' : 'tarjeta' }),
      ),
    );
    expect(cuantos(rs)).toEqual({ ok: 3, companias_saldo_a_favor: 7 });
    expect(await deudaEn(otra, centro)).toBe(100);
  });

  it('el mismo pago diez veces, o anularlo diez veces: uno solo', async () => {
    const empresa = await deudora(aqui, '9000');
    const id = randomUUID();
    const rs = await Promise.all(Array.from({ length: 10 }, () => anotar(empresa, { id })));
    expect(cuantos(rs)).toEqual({ ok: 1, pagos_compania_pkey: 9 });
    const anuladas = await Promise.all(
      Array.from({ length: 10 }, () => anotar(empresa, inversoDe(id, '1000'))),
    );
    expect(cuantos(anuladas)).toEqual({ ok: 1, pagos_compania_una_anulacion: 9 });
    expect([await deudaEn(empresa, centro), (await pagosDe(empresa)).length]).toEqual([9000, 2]);
  });

  it('anularlo mientras otro paga con lo que eso libera: nunca queda a favor', async () => {
    const [empresa, id] = [await deudora(aqui, '1000'), randomUUID()];
    await anotar(empresa, { id });
    const anula = teniendo(empresa, inversoDe(id, '1000'));
    await anula.escrito;
    const paga = anotar(empresa);
    await esperar(100);
    anula.soltar();
    expect([await anula.fin, await paga]).toEqual([null, 'ok']);
    expect(await deudaEn(empresa, centro)).toBe(0);
  });
});

describe('contra las rutas', () => {
  const porDeshacer = async () => {
    const empresa = await fiada();
    const { id } = await h.conLlegada(ana.llamar, { companiaId: empresa });
    return { empresa, id, ...(await pasada(ana.llamar, id, empresa)) };
  };

  it('deshacer el traslado mientras entra el pago: espera y dice que ya se pagó, sin decir cuánto', async () => {
    const { empresa, id, trasladoId } = await porDeshacer();
    const paga = teniendo(empresa, { monto: '1' });
    await paga.escrito;
    const r = deshacerPase(jefa.llamar, id, trasladoId);
    expect(await Promise.race([r, esperar(300, 'espera')])).toBe('espera');
    paga.soltar();
    expect(await paga.fin).toBeNull();
    niega(await r, 409, 'folio.traslado_pagado');
    expect(await deudaEn(empresa, centro)).toBe(239_999);
    // Anulado el pago, sí; y repetirlo sigue dando 200 sin deshacer dos veces.
    const [p] = await pagosDe(empresa);
    expect(await anotar(empresa, inversoDe(p!.id, '1'))).toBe('ok');
    for (let i = 0; i < 2; i += 1)
      sinFuga(await deshacerPase(jefa.llamar, id, trasladoId), 200, 'deshacer');
    expect(await deudaEn(empresa, centro)).toBe(0);
  });

  it('las dos sueltas, en cualquier orden: gana una y nunca queda a favor', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { empresa, id, trasladoId } = await porDeshacer();
      const [r, pago] = await Promise.all([
        esperar(i % 2 ? 0 : i * 4).then(() => deshacerPase(jefa.llamar, id, trasladoId)),
        esperar(i % 2 ? i * 4 : 0).then(() => anotar(empresa, { monto: '240000' })),
      ]);
      if (pago === 'ok') niega(r, 409, 'folio.traslado_pagado');
      else {
        expect(pago).toBe('companias_saldo_a_favor');
        sinFuga(r, 200, 'deshacer');
      }
      expect(await deudaEn(empresa, centro)).toBe(0);
    }
  });

  it('archivar mientras se paga o se anula: nunca queda archivada debiendo', async () => {
    const [empresa, id] = [await deudora(aqui, '1000'), randomUUID()];
    const paga = teniendo(empresa, { id });
    await paga.escrito;
    const archiva = jefa.llamar('POST', archivar(empresa));
    await esperar(200);
    paga.soltar();
    expect(await paga.fin).toBeNull();
    sinFuga(await archiva, 204, 'archivar');
    const [otra, suyo] = [await deudora(aqui, '1000'), randomUUID()];
    await anotar(otra, { id: suyo });
    const anula = teniendo(otra, inversoDe(suyo, '1000'));
    await anula.escrito;
    const niegaArchivar = jefa.llamar('POST', archivar(otra));
    await esperar(200);
    anula.soltar();
    expect(await anula.fin).toBeNull();
    niega(await niegaArchivar, 409, 'compania.con_saldo');
  });

  it('apagar la sede: ni debiendo, ni mientras se anula un pago', async () => {
    await correr(alla, -4, -2);
    const apagar = () => dueno('POST', `/api/v1/sedes/${playa}/desactivar`);
    const [empresa, id] = [await deudora(alla, '1000'), randomUUID()];
    niega(await apagar(), 409, 'sede.con_cuentas_por_cobrar');
    // Con su caja, y ya cerrada: abierta tampoco dejaría apagar la sede.
    const caja = await conCaja(ana.enOtra);
    const paga = teniendo(empresa, { id }, playa);
    paga.soltar();
    expect(await paga.fin).toBeNull();
    await cerrar(ana.enOtra, caja, conteo({ efectivo: '51000.00' }));
    const anula = teniendo(empresa, inversoDe(id, '1000'), playa);
    await anula.escrito;
    const [cierra] = [apagar(), await esperar(200)];
    anula.soltar();
    expect(await anula.fin).toBeNull();
    niega(await cierra, 409, 'sede.con_cuentas_por_cobrar');
  });
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"level":(50|60)|"estado":500/);
});
