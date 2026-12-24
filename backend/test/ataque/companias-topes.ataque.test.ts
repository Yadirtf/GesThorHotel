import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import {
  archivar,
  BUSQUEDAS,
  compania,
  COMPANIAS,
  companiasEnBase,
  conCompania,
  hechosDe,
  reactivar,
  rutaDe,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { estados } from './apoyo-habitaciones';
import { codigo } from './apoyo-invitaciones';
import { gerentes } from './apoyo-planes';
import { conToken, despedir } from './apoyo-reservas';
import { restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Cuánto puede pedir una sola cuenta sobre las empresas (#92) aunque cambie de red. */
const { hotelA } = inject('entorno');
let abusa: Awaited<ReturnType<typeof gerentes>>[number];
let otra: Awaited<ReturnType<typeof gerentes>>[number];

usarIpsDesde(7936);
beforeAll(async () => {
  await restaurarHoteles();
  await vaciarCompanias();
  [abusa, otra] = (await gerentes(2)) as [typeof abusa, typeof otra];
});
afterAll(async () => {
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

/** De diez en diez, cada tanda desde otra IP. */
async function rotando(veces: number, pedir: (i: number) => [string, string, unknown?]) {
  const rs: Respuesta[] = [];
  for (let i = 0; i < veces; i += 10) {
    const llamar = conToken(abusa.token, hotelA.sedeId);
    const tanda = Array.from({ length: Math.min(10, veces - i) }, (_, j) => pedir(i + j));
    rs.push(...(await Promise.all(tanda.map((p) => llamar(...p)))));
  }
  for (const r of rs.filter((x) => x.estado === 429)) {
    sinFuga(r, 429, 'tope');
    expect(codigo(r)).toBe('solicitud.limite_cuenta');
  }
  return estados(rs);
}

describe('topes por cuenta', () => {
  it('registrar: 30 por minuto, también con el cuerpo inválido, y otra cuenta sigue', async () => {
    const n = await rotando(40, (i) => ['POST', COMPANIAS, i < 5 ? {} : compania()]);
    expect(n).toEqual({ 201: 25, 400: 5, 429: 10 });
    expect(await companiasEnBase()).toHaveLength(25);
    await conCompania(otra.llamar);
  });

  it('buscar: 60 por minuto', async () => {
    const n = await rotando(70, () => ['POST', BUSQUEDAS, { texto: '9', archivadas: false }]);
    expect(n).toEqual({ 200: 60, 429: 10 });
  });

  it('editar: 60 por minuto, y sin cambiar nada no deja hechos', async () => {
    const c = await conCompania(otra.llamar);
    const n = await rotando(70, () => ['PATCH', rutaDe(c.companiaId), { version: 1, nit: 1 }]);
    expect(n).toEqual({ 400: 60, 429: 10 });
    for (let i = 0; i < 10; i += 1)
      sinFuga(
        await otra.llamar('PATCH', rutaDe(c.companiaId), { version: 1, telefono: c.telefono }),
        200,
        'igual',
      );
    expect(await hechosDe(c.companiaId)).toHaveLength(1);
  });

  it('archivar y reactivar comparten el cupo: la actividad no se inunda', async () => {
    const c = await conCompania(otra.llamar);
    const n = await rotando(70, (i) => ['POST', (i % 2 ? reactivar : archivar)(c.companiaId)]);
    expect(n).toEqual({ 204: 60, 429: 10 });
    expect((await hechosDe(c.companiaId)).length).toBeLessThanOrEqual(61);
  });
});
