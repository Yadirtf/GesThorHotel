import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { archivar, conCompania, hechosDe, sinFuga, vaciarCompanias } from './apoyo-companias';
import { estados } from './apoyo-habitaciones';
import {
  asociadaEnBase,
  asociar,
  eventosDeFicha,
  type Leido,
  limpiarHuespedes,
  ponerContacto,
  revocar,
  ruta,
  sembrarAsociada,
  sembrarFicha,
  TEXTO_ANTERIOR,
} from './apoyo-huespedes';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { porTurnos } from './apoyo-planes';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** La empresa del huésped a la vez (#92): dos asociaciones, reintentos, retirar, autorizar, corregir y archivar. */
let alguien: () => Llamar;
let admin: Llamar;
let leido: Leido;
let ids: string[];

usarIpsDesde(16384);
beforeAll(async () => {
  await restaurarHoteles();
  await limpiarHuespedes();
  await vaciarCompanias();
  leido = await ponerContacto('hotelA');
  alguien = porTurnos(await recepcionistas(6));
  admin = await como('administrador');
  ids = [];
  for (let i = 0; i < 4; i += 1) ids.push((await conCompania(admin)).companiaId);
});
afterAll(async () => {
  await limpiarHuespedes();
  await vaciarCompanias();
  await despedir();
  await restaurarHoteles();
});

const nueva = async (versionTexto = leido.versionTexto) =>
  (await sembrarFicha('hotelA', { ...leido, versionTexto })).huespedId;
async function aLaVez(pedidos: (() => Promise<Respuesta>)[]): Promise<Respuesta[]> {
  const rs = await Promise.all(pedidos.map((p) => p()));
  for (const r of rs) {
    expect([200, 204, 409], r.texto).toContain(r.estado);
    sinFuga(r, r.estado, 'carrera');
  }
  return rs;
}
const veces = <T>(n: number, f: (i: number) => T): T[] => Array.from({ length: n }, (_, i) => f(i));
const actualizaciones = async (id: string) =>
  (await eventosDeFicha(id)).filter((e) => e.tipo === 'huespedes.huesped-actualizado').length;

describe('la empresa del huésped a la vez', () => {
  it('cuatro distintas con la misma versión: gana una y la respuesta es la guardada', async () => {
    for (let v = 0; v < 4; v += 1) {
      const id = await nueva();
      const rs = await aLaVez(ids.map((c) => () => asociar(alguien(), id, c)));
      expect(estados(rs)).toEqual({ 200: 1, 409: 3 });
      const base = await asociadaEnBase(id);
      const ganadora = rs.find((r) => r.estado === 200)!;
      expect(ganadora.json).toMatchObject({ version: 2, compania: { companiaId: base.compania } });
      expect([base.version, await actualizaciones(id)]).toEqual([2, 1]);
    }
  });

  it('la misma petición 12 veces, y un reintento tardío: un solo cambio y la misma respuesta', async () => {
    const id = await nueva();
    const pedir = (i: number) => () =>
      asociar(alguien(), id, i % 2 ? ids[0] : ids[0]!.toUpperCase());
    const rs = [...(await aLaVez(veces(12, pedir))), await pedir(0)()];
    expect(estados(rs)).toEqual({ 200: 13 });
    expect(new Set(rs.map((r) => r.texto)).size).toBe(1);
    expect([(await asociadaEnBase(id)).version, await actualizaciones(id)]).toEqual([2, 1]);
  });

  it('un reintento viejo no pisa el cambio que vino después', async () => {
    const id = await nueva();
    sinFuga(await asociar(alguien(), id, ids[0]), 200, 'primera');
    sinFuga(await asociar(alguien(), id, ids[1], 2), 200, 'segunda');
    const tarde = await asociar(alguien(), id, ids[0], 1);
    expect(codigo(tarde)).toBe('huesped.version_vieja');
    expect(codigo(await asociar(alguien(), id, null, 2))).toBe('huesped.version_vieja');
    expect(await asociadaEnBase(id)).toMatchObject({ compania: ids[1], version: 3 });
  });

  it('asociar y corregir a la vez con la misma versión: entra uno, y corregir no borra la empresa', async () => {
    for (let v = 0; v < 5; v += 1) {
      const id = await nueva();
      const rs = await aLaVez([
        () => asociar(alguien(), id, ids[0]),
        () => alguien()('PATCH', ruta(id), { version: 1, nombres: `Turno ${v}` }),
      ]);
      expect(estados(rs)).toEqual({ 200: 1, 409: 1 });
      const base = await asociadaEnBase(id);
      expect([base.version, base.compania]).toEqual([2, rs[0]!.estado === 200 ? ids[0] : null]);
    }
  });

  it('retirar a la vez: después nadie la ve ni la cambia, y no hay 500', async () => {
    for (let v = 0; v < 5; v += 1) {
      const id = await nueva();
      const rs = await aLaVez([
        ...ids.map((c) => () => asociar(alguien(), id, c)),
        () => revocar(alguien(), id),
        () => revocar(alguien(), id),
      ]);
      const puestas = rs.slice(0, 4).filter((r) => r.estado === 200).length;
      expect(puestas).toBeLessThanOrEqual(1);
      expect(rs.slice(4).map((r) => r.json?.compania)).toEqual([null, null]);
      expect((await alguien()('GET', ruta(id))).json?.compania).toBeNull();
      expect(codigo(await asociar(alguien(), id, ids[3], 1 + puestas))).toBe(
        'huesped.sin_autorizacion',
      );
      expect(await asociadaEnBase(id)).toMatchObject({ version: 1 + puestas, decisiones: 2 });
    }
  });

  it('aceptar el texto nuevo a la vez: solo se guarda si la aceptación entró primero', async () => {
    for (let v = 0; v < 5; v += 1) {
      const id = await nueva(TEXTO_ANTERIOR);
      const [aceptada, puesta] = await aLaVez([
        () =>
          alguien()('POST', ruta(id, '/autorizaciones'), {
            ...{ decision: 'otorgada', previa: 1, ...leido },
          }),
        () => asociar(alguien(), id, ids[0]),
      ]);
      expect(aceptada!.estado).toBe(200);
      if (puesta!.estado === 409) expect(codigo(puesta!)).toBe('autorizacion.no_cubre_compania');
      expect((await asociadaEnBase(id)).compania).toBe(puesta!.estado === 200 ? ids[0] : null);
    }
  });

  it('archivar la empresa a la vez: se conserva marcada como archivada o se rechaza', async () => {
    for (let v = 0; v < 6; v += 1) {
      const { companiaId } = await conCompania(admin);
      const fichas = await Promise.all(veces(3, () => nueva()));
      const [, ...rs] = await aLaVez([
        () => admin('POST', archivar(companiaId)),
        ...fichas.map((id) => () => asociar(alguien(), id, companiaId)),
      ]);
      for (const [i, r] of rs.entries()) {
        const vista = (await alguien()('GET', ruta(fichas[i]!))).json?.compania;
        if (r.estado === 200) expect(vista).toMatchObject({ companiaId, archivada: true });
        else expect([codigo(r), vista]).toEqual(['huesped.compania_archivada', null]);
      }
      expect(await hechosDe(companiaId)).toHaveLength(2);
    }
  });

  it('quitarla 8 veces a la vez: un cambio, y otra vez no deja más eventos', async () => {
    const id = await nueva();
    await sembrarAsociada(id, ids[0]!);
    const rs = await aLaVez(veces(8, () => () => asociar(alguien(), id, null)));
    expect(estados(rs)).toEqual({ 200: 8 });
    sinFuga(await asociar(alguien(), id, null, 1), 200, 'otra vez');
    expect(await asociadaEnBase(id)).toMatchObject({ compania: null, version: 2 });
    expect(await actualizaciones(id)).toBe(1);
  });
});
