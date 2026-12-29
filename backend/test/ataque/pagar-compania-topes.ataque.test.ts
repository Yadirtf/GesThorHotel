import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { administradoras } from './apoyo-anular';
import { estados } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  anularle,
  cajasAbiertas,
  niega,
  pagarle,
  pago,
  queda,
  retuvo,
  sinCobrar,
} from './apoyo-pagar-compania';
import { deudora } from './apoyo-pagos-compania';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { hotelListo, limpiarTraslados } from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuántas veces puede anotar o anular cada persona (#101): cambiar de red no lo salta y a las demás no les toca. */
const { sedeId: centro } = inject('entorno').hotelA;
let jefas: Empleado[];
let empresa: string;

usarIpsDesde(38400);
beforeAll(async () => {
  await limpiarTraslados();
  jefas = await administradoras(3);
  const aqui = await (await hotelListo(await como('dueno'), 1)).reservada(jefas[0]!.llamar);
  await cajasAbiertas(aqui);
  empresa = await deudora(aqui, '100000');
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});

/** De diez en diez, cada diez desde otra red. */
async function rotando(token: string, veces: number, intento: (l: Llamar, i: number) => unknown) {
  const rs: Respuesta[] = [];
  for (let i = 0; i < veces; i += 10) {
    const llamar = conToken(token, centro);
    const diez = Array.from({ length: 10 }, (_, j) => intento(llamar, i + j));
    rs.push(...((await Promise.all(diez)) as Respuesta[]));
  }
  return rs;
}

it('anotar y anular comparten 20 por minuto, sirvan o no; otra persona sigue', async () => {
  await sinCobrar(async () => {
    const rs = await rotando(jefas[0]!.token, 40, (l, i) =>
      i % 2 ? pagarle(l, empresa, {}) : anularle(l, empresa, randomUUID()),
    );
    expect(rs.filter((r) => r.estado === 429)).toHaveLength(20);
    for (const r of rs) expect([400, 404, 429]).toContain(r.estado);
    niega(
      rs.find((r) => r.estado === 429)!,
      429,
      'solicitud.limite_cuenta',
    );
  });
  queda(await pagarle(jefas[1]!.llamar, empresa), 99_000);
});

it('adivinar cuánto debe una empresa probando saldos también se frena', () =>
  sinCobrar(async () => {
    const rs = await rotando(jefas[2]!.token, 30, (l, i) =>
      pagarle(l, empresa, (i % 2 ? pago : retuvo)({ saldoVisto: `${i + 1}.00` })),
    );
    expect(estados(rs)).toEqual({ 409: 20, 429: 10 });
  }));
