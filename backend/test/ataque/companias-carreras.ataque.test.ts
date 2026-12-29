import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  archivar,
  compania,
  COMPANIAS,
  companiasEnBase,
  conCompania,
  filaDe,
  hechosDe,
  nitNuevo,
  reactivar,
  rellenar,
  rutaDe,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import { estados } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { gerentes, porTurnos } from './apoyo-planes';
import { despedir } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Empresas a la vez (#92): mismo NIT, reintentos, versión, archivar contra editar y el tope de 1.000. */
const { empresaId } = inject('entorno').hotelA;
let alguien: () => Llamar;

usarIpsDesde(7680);
beforeAll(async () => {
  await restaurarHoteles();
  alguien = porTurnos(await gerentes(8));
});
beforeEach(vaciarCompanias);
afterAll(async () => {
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

async function aLaVez(
  n: number,
  posibles: readonly number[],
  pedir: (i: number) => Promise<Respuesta>,
) {
  const rs = await Promise.all(Array.from({ length: n }, (_, i) => pedir(i)));
  for (const r of rs) {
    expect(posibles, r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'carrera');
  }
  return rs;
}
const tiposDe = async (id: string) => (await hechosDe(id)).map((h) => h.tipo.split('-').at(-1));

describe('registrar a la vez', () => {
  it('el mismo NIT escrito de tres formas: entra una y las demás 409', async () => {
    const formas = ['900373913', '900.373.913-4', ' 900373913-4 '];
    const rs = await aLaVez(24, [201, 409], (i) =>
      alguien()('POST', COMPANIAS, compania({ nit: formas[i % 3] })),
    );
    expect(estados(rs)).toEqual({ 201: 1, 409: 23 });
    expect(new Set(rs.filter((r) => r.estado === 409).map(codigo))).toEqual(
      new Set(['compania.nit_en_uso']),
    );
    expect(await companiasEnBase()).toHaveLength(1);
  });

  it('la misma petición repetida: una fila, un hecho y la misma respuesta', async () => {
    const c = compania();
    // Varias tandas: la que pierde solo a veces lee entre la confirmación de la otra.
    for (let vuelta = 0; vuelta < 8; vuelta += 1) {
      const p = vuelta ? compania() : c;
      const mayusculas = { ...p, companiaId: p.companiaId.toUpperCase() };
      const rs = await aLaVez(12, [201], (i) =>
        alguien()('POST', COMPANIAS, i % 2 ? p : mayusculas),
      );
      expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
      expect(await tiposDe(p.companiaId)).toEqual(['creada']);
    }
  });

  it('el id ya usado con otros datos: 409 y no cambia la primera', async () => {
    const c = await conCompania(alguien());
    const antes = await filaDe(c.companiaId);
    for (const otra of [{ nit: nitNuevo() }, { correo: null }, { razonSocial: 'Otra Cosa' }])
      expect(codigo(await alguien()('POST', COMPANIAS, { ...c, ...otra }))).toBe(
        'compania.id_en_uso',
      );
    expect(await filaDe(c.companiaId)).toEqual(antes);
  });

  it('el mismo id con NIT distintos: gana uno y ningún otro lo pisa', async () => {
    const { companiaId } = compania();
    const rs = await aLaVez(12, [201, 409], () =>
      alguien()('POST', COMPANIAS, compania({ companiaId })),
    );
    expect(estados(rs)).toEqual({ 201: 1, 409: 11 });
    const [fila, ...mas] = await companiasEnBase();
    expect(mas).toEqual([]);
    expect(rs.find((r) => r.estado === 201)!.texto).toContain(fila!.nit);
  });

  it('cerca del tope: contando las archivadas, y una ráfaga lo pasa por pocas o por ninguna', async () => {
    await rellenar(empresaId, 995, true);
    const rs = await aLaVez(30, [201, 409], () => alguien()('POST', COMPANIAS, compania()));
    const total = (await companiasEnBase()).length;
    expect(total).toBeGreaterThanOrEqual(1000);
    // El caso de uso lo acepta como freno de abuso; más allá de las conexiones del pool sería otra cosa.
    expect(total, `quedaron ${total}`).toBeLessThanOrEqual(1015);
    expect(
      rs.filter((r) => r.estado === 409).every((r) => codigo(r) === 'compania.tope_alcanzado'),
    ).toBe(true);
    const otra = await alguien()('POST', COMPANIAS, compania());
    sinFuga(otra, 409, 'después del tope');
  });
});

describe('cambiar a la vez', () => {
  it('con la misma versión: gana uno, los demás deben revisar', async () => {
    const c = await conCompania(alguien());
    const dueno = await como('dueno');
    const rs = await aLaVez(16, [200, 409], (i) =>
      dueno('PATCH', rutaDe(c.companiaId), {
        ...{ version: 1, credito: { plazoDias: i + 1, cupo: null } },
      }),
    );
    expect(estados(rs)).toEqual({ 200: 1, 409: 15 });
    const fila = await filaDe(c.companiaId);
    expect(rs.find((r) => r.estado === 200)!.json).toMatchObject({
      ...{ version: 2, credito: { plazoDias: fila.plazo_dias, cupo: null } },
    });
    expect(await tiposDe(c.companiaId)).toEqual(['creada', 'actualizada']);
  });

  it('archivar y editar a la vez: ninguna edición entra después de archivar', async () => {
    for (let vuelta = 0; vuelta < 4; vuelta += 1) {
      const c = await conCompania(alguien());
      const rs = await aLaVez(12, [200, 204, 409], (i) =>
        i % 3 === 1
          ? alguien()('POST', archivar(c.companiaId))
          : alguien()('PATCH', rutaDe(c.companiaId), { version: 1, telefono: `30100000${10 + i}` }),
      );
      const fila = await filaDe(c.companiaId);
      const ediciones = rs.filter((r) => r.estado === 200).length;
      expect(ediciones).toBeLessThanOrEqual(1);
      expect([fila.archivada, fila.version]).toEqual([true, 2 + ediciones]);
      const hechos = await hechosDe(c.companiaId);
      expect(hechos).toHaveLength(2 + ediciones);
    }
  });

  it('archivar y reactivar sin parar: cada hecho es un cambio de verdad', async () => {
    const c = await conCompania(alguien());
    await aLaVez(30, [204], (i) => alguien()('POST', (i % 2 ? archivar : reactivar)(c.companiaId)));
    const fila = await filaDe(c.companiaId);
    const hechos = await tiposDe(c.companiaId);
    expect(fila.version).toBe(hechos.length);
    const [archivadas, vueltas] = ['archivada', 'reactivada'].map(
      (t) => hechos.filter((h) => h === t).length,
    );
    expect(archivadas! - vueltas!).toBe(fila.archivada ? 1 : 0);
  });
});
