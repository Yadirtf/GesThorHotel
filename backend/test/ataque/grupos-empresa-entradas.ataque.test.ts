import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { apartar, masPara, niega, pedidoBloqueo, sinTocar } from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import { type CompaniaPedida, conCompania, sinFuga, vaciarCompanias } from './apoyo-companias';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { crear, habitaciones, pedidoGrupo, porTurnos } from './apoyo-grupos';
import { registroDesde } from './apoyo-habitaciones';
import { gerentes } from './apoyo-planes';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** La empresa de un grupo mal escrita, de otro tipo o con otro nombre (#246): 400, nunca un 500. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let tipo: TipoSembrado;
let mia: CompaniaPedida;
const quien = porTurnos(() => personal);

usarIpsDesde(22272);
beforeAll(async () => {
  await limpiar();
  await vaciarCompanias();
  tipo = await enVenta(await como('dueno'), 6);
  personal = await recepcionistas(8);
  mia = await conCompania((await gerentes(1))[0]?.llamar ?? (await como('dueno')));
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await vaciarCompanias();
});

const grupo = (cambios = {}) => pedidoGrupo(habitaciones(tipo.tipoId, 2), cambios);

describe('la empresa que responde', () => {
  it('ids de otro tipo o mal escritos: 400 en su campo, al crear y al apartar', () =>
    sinTocar(async () => {
      const id = mia.companiaId;
      for (const companiaId of [
        ...['', 'null', '__proto__', "' OR 1=1 --", '\u0000', 'a'.repeat(50_000)],
        ...[0, true, [], {}, [null], { $ne: null }],
        ...[`{${id}}`, `${id} `, `urn:uuid:${id}`, id.replaceAll('-', ''), [id], { id }],
      ]) {
        const muestra = JSON.stringify(companiaId).slice(0, 60);
        for (const r of [
          await crear(quien(), grupo({ companiaId })),
          await apartar(quien(), pedidoBloqueo(tipo.tipoId, 1, { companiaId })),
        ]) {
          sinFuga(r, 400, muestra);
          expect(Object.keys(r.json?.campos ?? {}), muestra).toEqual(['companiaId']);
        }
      }
    }));

  it('con otro nombre, en una habitación o con lo que decide el servidor: 400', () =>
    sinTocar(async () => {
      const { companiaId } = mia;
      for (const extra of [
        ...[{ compania: 'Viajes' }, { compania_id: companiaId }, { empresa: { companiaId } }],
        ...[{ empresaId: hotelA.empresaId }, { nit: mia.nit }, { archivada: false }],
        { responsable: { companiaId } },
      ]) {
        const muestra = JSON.stringify(extra);
        sinFuga(await crear(quien(), grupo({ companiaId, ...extra })), 400, muestra);
        const b = pedidoBloqueo(tipo.tipoId, 1, { companiaId, ...extra });
        sinFuga(await apartar(quien(), b), 400, muestra);
      }
      const dentro = habitaciones(tipo.tipoId, 2).map((h) => ({ ...h, companiaId }));
      sinFuga(await crear(quien(), pedidoGrupo(dentro)), 400, 'en una habitación');
    }));
});

describe('las dos formas de decirlo', () => {
  it('apartar sin decir quién responde no abre un grupo, ni con la empresa en null', () =>
    sinTocar(async () => {
      const { grupoId } = pedidoBloqueo(tipo.tipoId);
      for (const cambios of [{}, { companiaId: null }]) {
        const r = await apartar(quien(), masPara(grupoId, tipo.tipoId, 1, cambios));
        niega(r, 404, 'grupo.no_encontrado');
      }
    }));

  it('en mayúsculas o sin mandar la persona es la misma empresa', async () => {
    const enMayusculas = grupo({ companiaId: mia.companiaId.toUpperCase() });
    const sinPersona = pedidoBloqueo(tipo.tipoId, 1, {
      ...{ companiaId: mia.companiaId, responsableId: undefined },
    });
    for (const r of [
      await crear(quien(), enMayusculas),
      await crear(quien(), { ...enMayusculas, companiaId: mia.companiaId }),
      await apartar(quien(), sinPersona),
      await apartar(quien(), { ...sinPersona, responsableId: null }),
    ]) {
      sinFuga(r, 201, 'la misma');
      expect(r.json?.responsable).toBe(mia.razonSocial);
    }
  });

  it('nada de esto dejó un error en el registro', () => {
    expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/);
  });
});
