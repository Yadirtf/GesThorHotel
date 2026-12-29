import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { cerrada, cerrar, conCaja, conteo } from './apoyo-caja';
import { correr } from './apoyo-cambios';
import { consultar, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  anularle,
  pagado,
  pagarle,
  pago,
  queda,
  rastro,
  retuvo,
  sinCobrar,
  sinFuga,
} from './apoyo-pagar-compania';
import { deudaEn, deudora, fiarle } from './apoyo-pagos-compania';
import { despedir } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { conRoles, hotelListo, limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Pagar y anular en dos sedes, y mientras una se apaga (#101): cada peso en la suya y ninguna apagada debiendo. */
const { empresaId, sedeId: centro, sedeSinRol: playa } = inject('entorno').hotelA;
const marca = registroDesde().length;
type Quien = Awaited<ReturnType<typeof conRoles>>;
let cobran: Quien[];
let anula: Quien;
let dueno: Llamar;
let aqui: string;
let alla: string;

usarIpsDesde(39424);
beforeAll(async () => {
  await limpiarTraslados();
  dueno = await como('dueno');
  cobran = [];
  for (let i = 0; i < 3; i += 1) cobran.push(await conRoles('administrador', 'administrador'));
  anula = cobran.pop()!;
  const { llamar, enOtra } = cobran[0]!;
  aqui = await (await hotelListo(dueno, 1)).reservada(llamar);
  const h = await hotelListo(await como('dueno', 'hotelA', playa), 1);
  alla = await h.reservada(enOtra);
});
afterAll(async () => {
  await consultar("UPDATE sedes SET estado = 'activa' WHERE empresa_id = $1", [empresaId]);
  await despedir();
  await limpiarTraslados();
});

it('la misma empresa en las dos sedes a la vez: cada una baja lo suyo y nadie se bloquea', async () => {
  const empresa = await deudora(aqui, '100000');
  await fiarle(empresa, alla, '100000');
  for (let i = 0; i < 4; i += 1) {
    const debe = 100_000 - 1000 * i;
    const cuerpo = () => retuvo({ saldoVisto: `${debe}.00` });
    const [quien, otra] = [cobran[i % 2]!, cobran[(i + 1) % 2]!];
    const rs = await Promise.all([
      pagarle(quien.llamar, empresa, cuerpo()),
      pagarle(otra.enOtra, empresa, cuerpo()),
      dueno('PATCH', `/api/v1/companias/${empresa}`, { version: 1, correo: `a${i}@a.test` }),
    ]);
    queda(rs[0], debe - 1000);
    queda(rs[1], debe - 1000);
  }
  expect([await deudaEn(empresa, centro), await deudaEn(empresa, playa)]).toEqual([96_000, 96_000]);
  expect(await rastro(empresa)).toEqual([8, 8]);
  await consultar('DELETE FROM pagos_compania WHERE compania_id = $1', [empresa]);
  await consultar('DELETE FROM traslados_folio WHERE compania_id = $1', [empresa]);
});

it('contra desactivar la sede: ni apagada debiendo, ni un pago que vuelve en una apagada', async () => {
  await correr(alla, -4, -2);
  const deLaSede = (que: string) => dueno('POST', `/api/v1/sedes/${playa}/${que}`);
  const gano = { anular: 0, apagar: 0 };
  for (let i = 0; i < 6; i += 1) {
    const empresa = await deudora(alla, '1000');
    const { enOtra: cobra } = cobran[i % 2]!;
    const caja = await conCaja(cobra);
    const id = await pagado(cobra, empresa, pago({ saldoVisto: '1000.00' }));
    expect(cerrada(await cerrar(cobra, caja, conteo({ efectivo: '51000.00' })))).toBe(true);
    const [r, d] = await Promise.all([
      esperar(i % 2 ? 8 : 0).then(() => anularle(anula.enOtra, empresa, id)),
      esperar(i % 2 ? 0 : 8).then(() => deLaSede('desactivar')),
    ]);
    if (r.estado === 200) {
      gano.anular += 1;
      queda(r, 1000);
      expect(d.json?.codigo, d.texto).toBe('sede.con_cuentas_por_cobrar');
      await consultar('DELETE FROM pagos_compania WHERE compania_id = $1', [empresa]);
      await consultar('DELETE FROM traslados_folio WHERE compania_id = $1', [empresa]);
      continue;
    }
    gano.apagar += 1;
    expect(d.estado, d.texto).toBeLessThan(300);
    // Apagada, ni se anula ni se cobra.
    await sinCobrar(async () => {
      for (const x of [
        r,
        await anularle(anula.enOtra, empresa, id),
        await pagarle(cobra, empresa),
      ]) {
        expect([403, 404, 409], x.texto).toContain(x.estado);
        sinFuga(x, x.estado, 'apagada');
      }
    });
    expect(await deudaEn(empresa, playa)).toBe(0);
    expect((await deLaSede('reactivar')).estado).toBeLessThan(300);
  }
  // La carrera ocurrió en los dos sentidos.
  expect([gano.anular > 0, gano.apagar > 0], JSON.stringify(gano)).toEqual([true, true]);
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"level":(50|60)|"estado":500/);
});
