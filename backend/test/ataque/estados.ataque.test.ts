import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { tipoCon, type TipoSembrado } from './apoyo-disponibilidad';
import {
  dejar,
  fotoEstados,
  guardado,
  marcar,
  personalCon,
  rutaEstado,
  sinRastro,
  tablero,
  TABLERO,
} from './apoyo-estados';
import { consultar } from './apoyo-habitaciones';
import { conToken, despedir, type Empleado } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { cuerpoDe } from './apoyo-tarifas';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Quién ve y quién cambia el estado del día (#81): empresas, sedes y tokens. */
const { hotelA, hotelB } = inject('entorno');
let ama: Empleado;
let mio: TipoSembrado;
let playa: TipoSembrado;
let ajeno: TipoSembrado;

usarIpsDesde(14);
beforeAll(async () => {
  await restaurarHoteles();
  mio = await tipoCon(await como('dueno'), 6);
  playa = await tipoCon(await como('dueno', 'hotelA', hotelA.sedeSinRol), 1);
  ajeno = await tipoCon(await como('dueno', 'hotelB'), 1);
  ama = await personalCon('ama-de-llaves');
});
afterAll(async () => {
  await despedir();
  await restaurarHoteles();
});

const sinCambiar = async (trabajo: () => Promise<void>) => {
  const antes = await fotoEstados();
  await trabajo();
  expect(await fotoEstados()).toEqual(antes);
};

describe('entre empresas y sedes', () => {
  it('el tablero trae solo la sede activa, sin nada más que lo del contrato', async () => {
    const { llamar } = ama;
    expect(Object.keys(await tablero(llamar)).sort()).toEqual([...mio.ids].sort());
    const r = await llamar(
      'GET',
      `${TABLERO}?sedeId=${hotelB.sedeId}&empresaId=${hotelB.empresaId}`,
    );
    sinRastro(r, 200, 'con filtros inventados');
    for (const id of [...playa.ids, ...ajeno.ids, hotelA.empresaId, hotelA.sedeId])
      expect(r.texto).not.toContain(id);
    expect(Object.keys(r.json!).sort()).toEqual(['habitaciones', 'pisos']);
    for (const h of r.json!.habitaciones as object[])
      expect(Object.keys(h).sort()).toEqual(['estado', 'habitacionId', 'numero', 'pisoId']);
  });

  it('marcar una de otra empresa o sede: el mismo 404 que una inventada, sea cual sea su estado', async () => {
    await dejar(await como('dueno', 'hotelB'), ajeno.ids[0]!, 'limpia');
    await sinCambiar(async () => {
      for (const llamar of [ama.llamar, await como('dueno')])
        for (const estado of ['limpia', 'sucia', 'fuera-de-servicio'] as const) {
          const inventada = await marcar(llamar, randomUUID(), estado, 'limpia');
          sinRastro(inventada, 404, 'inventada');
          for (const id of [
            ajeno.ids[0]!,
            playa.ids[0]!,
            ajeno.ids[0]!.toUpperCase(),
            mio.tipoId,
          ]) {
            const r = await marcar(llamar, id, estado, 'limpia');
            sinRastro(r, 404, `${estado} ${id}`);
            expect(cuerpoDe(r)).toEqual(cuerpoDe(inventada));
          }
        }
    });
  });

  it('con la cabecera de una sede ajena, sin rol, rara o ausente: 4xx y sin datos', async () => {
    const { token } = ama;
    await sinCambiar(async () => {
      for (const sede of [
        hotelA.sedeSinRol,
        hotelB.sedeId,
        randomUUID(),
        `${hotelA.sedeId}, ${hotelA.sedeSinRol}`,
        `${hotelA.sedeId}' OR 1=1`,
        '',
      ]) {
        const llamar = conToken(token, sede);
        const rs = [
          await llamar('GET', TABLERO),
          await marcar(llamar, playa.ids[0]!, 'limpia'),
          await marcar(llamar, ajeno.ids[0]!, 'sucia', 'limpia'),
        ];
        for (const r of rs) {
          expect([400, 403], `${sede}: ${r.texto}`).toContain(r.estado);
          expect(r.texto).not.toMatch(/habitaciones"|numero/);
        }
      }
    });
  });

  it('el mismo id de habitación en dos empresas: marcar en una no toca la otra', async () => {
    const b = await como('dueno', 'hotelB');
    const gemela = await tipoCon(b, 1, { ...mio, ids: [mio.ids[5]!] });
    await dejar(ama.llamar, mio.ids[5]!, 'fuera-de-servicio');
    expect((await tablero(b))[gemela.ids[0]!]).toBe('sucia');
    await dejar(b, gemela.ids[0]!, 'inspeccionada');
    expect((await tablero(ama.llamar))[mio.ids[5]!]).toBe('fuera-de-servicio');
    const filas = await consultar('SELECT 1 FROM estados_habitacion WHERE habitacion_id = $1', [
      mio.ids[5],
    ]);
    expect(filas).toHaveLength(2);
  });
});

describe('sin sesión válida', () => {
  it('sin token, roto o con la firma cambiada: 401 en las dos rutas', async () => {
    const [cabeza, carga, firma] = ama.token.split('.') as [string, string, string];
    const nada = Buffer.from('{"alg":"none"}').toString('base64url');
    for (const token of [
      '',
      'x',
      `${cabeza}.${carga}.${[...firma].reverse().join('')}`,
      `${nada}.${carga}.`,
      `${nada}.${carga}.${firma}`,
    ]) {
      const cabeceras = { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId };
      const desde = ipNueva();
      const cuerpo = { estado: 'limpia', estadoVisto: 'sucia' };
      sinRastro(await pedir('GET', TABLERO, { cabeceras, desde }), 401, token);
      const r = await pedir('PUT', rutaEstado(mio.ids[3]!), { cabeceras, cuerpo, desde });
      sinRastro(r, 401, token);
    }
    expect(await guardado(mio.ids[3]!)).toBeUndefined();
  });
});
