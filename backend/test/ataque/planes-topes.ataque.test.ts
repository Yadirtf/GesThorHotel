import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { estados, eventosDe } from './apoyo-habitaciones';
import {
  archivado,
  conPlan,
  gerentes,
  plan,
  PLANES,
  planesEnBase,
  rutaDe,
  sinFuga,
} from './apoyo-planes';
import { conToken, despedir } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto puede pedir una sola cuenta sobre los planes (#79) aunque cambie de red. */
const { sedeId } = inject('entorno').hotelA;
let abusa: Awaited<ReturnType<typeof gerentes>>[number];
let otra: Awaited<ReturnType<typeof gerentes>>[number];

usarIpsDesde(80);
beforeAll(async () => {
  await restaurarHoteles();
  [abusa, otra] = (await gerentes(2)) as [typeof abusa, typeof otra];
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

/** De una en una, cada diez desde otra IP. */
async function rotando(veces: number, pedir: (i: number) => [string, string, unknown?]) {
  const rs: Respuesta[] = [];
  let llamar = conToken(abusa.token, sedeId);
  for (let i = 0; i < veces; i += 1) {
    if (i % 10 === 0) llamar = conToken(abusa.token, sedeId);
    rs.push(await llamar(...pedir(i)));
  }
  return rs;
}

describe('topes por cuenta', () => {
  it('crear y archivar sin parar no llena la tabla: 20 por minuto, y otra cuenta sigue', async () => {
    let creados = 0;
    for (let i = 0; i < 25; i += 1) {
      const p = plan();
      const [r] = await rotando(1, () => ['POST', PLANES, p]);
      if (r!.estado === 201) {
        creados += 1;
        sinFuga((await rotando(1, () => ['POST', archivado(p.planId)]))[0]!, 204, 'archivar');
      } else {
        sinFuga(r!, 429, 'tope');
        expect(r!.json?.codigo).toBe('solicitud.limite_cuenta');
      }
    }
    expect(creados).toBe(20);
    expect(await planesEnBase()).toHaveLength(20);
    await conPlan(otra.llamar);
  });

  it('un cuerpo inválido también cuenta', async () => {
    const rs = await rotando(5, () => ['POST', PLANES, {}]);
    expect(estados(rs)).toEqual({ 429: 5 });
  });

  it('ajustar sin cambiar nada no deja eventos ni filas nuevas', async () => {
    const p = await conPlan(otra.llamar);
    const iguales = { suplemento: '20000.00', descuento: 10 };
    const rs = await rotando(30, () => ['PATCH', rutaDe(p.planId), iguales]);
    expect(estados(rs)).toEqual({ 200: 30 });
    expect(await eventosDe(inject('entorno').hotelA.empresaId, p.planId)).toEqual([
      'tarifas.plan-creado',
    ]);
  });
});
