import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { apartado, apartar, liberar, masPara, niega, plazo, sinTocar } from './apoyo-bloqueos';
import { cancelar, cuerpo, guardada, limpiar, mover } from './apoyo-cambios';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  reactivar,
  vaciarCompanias,
} from './apoyo-companias';
import { confirmado, confirmar } from './apoyo-confirmar';
import { conConvenio, puesto, sinFuga } from './apoyo-convenios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import {
  agregar,
  crear,
  habitaciones,
  pedidoGrupo,
  porTurnos,
  vendido,
  venta,
  ver,
} from './apoyo-grupos';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { gerentes, type PlanPedido } from './apoyo-planes';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** La empresa que responde, archivada o con convenio (#246): qué se puede seguir haciendo y a qué precio. */
const ARCHIVADA = 'grupo.compania_archivada';
const NO_HAY = 'reserva.plan_no_disponible';
/** Dos habitaciones, dos noches, con el 10 %. */
const DOS_CON_DESCUENTO = '432000.00';
let personal: Empleado[];
let tipo: TipoSembrado;
let admin: Llamar;
const quien = porTurnos(() => personal);

usarIpsDesde(21504);
beforeAll(async () => {
  await limpiar();
  await vaciarCompanias();
  tipo = await enVenta(await como('dueno'), 30);
  personal = await recepcionistas(6);
  admin = (await gerentes(1))[0]?.llamar ?? (await como('dueno'));
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await vaciarCompanias();
});

const una = (cambios = {}) => venta(habitaciones(tipo.tipoId, 1), cambios);
const cambiarla = async (ruta: string) => sinFuga(await admin('POST', ruta), 204, ruta);
/** Un grupo con dos vendidas y dos apartadas, de una empresa nueva. */
async function deEmpresa(cambios = {}) {
  const c = await conCompania(admin);
  const { companiaId } = c;
  const g = await vendido(quien(), tipo.tipoId, 2, { companiaId, ...cambios });
  const { grupoId } = g.p;
  const p = masPara(grupoId, tipo.tipoId, 2);
  sinFuga(await apartar(quien(), p), 201, 'apartar más');
  return { ...g, c, grupoId, b: p, lote: { ...p, tipoId: tipo.tipoId } };
}

describe('archivada', () => {
  it('no se agrega, confirma, aparta ni alarga; al reactivarla, sí', async () => {
    const { c, grupoId, b, lote } = await deEmpresa();
    await cambiarla(archivar(c.companiaId));
    await sinTocar(async () => {
      for (const [que, r] of [
        ['agregar', await agregar(quien(), grupoId, una())],
        ['agregar con otro total', await agregar(quien(), grupoId, una({ totalVisto: '1.00' }))],
        ['confirmar', await confirmar(quien(), lote)],
        ['apartar', await apartar(quien(), masPara(grupoId, tipo.tipoId))],
        ['alargar', await plazo(quien(), b.bloqueoId, dia(7))],
      ] as const)
        niega(r, 409, ARCHIVADA, que);
    });
    const visto = (await ver(quien(), grupoId)).json;
    expect(visto).toMatchObject({ responsable: c.razonSocial, empresa: { archivada: true } });
    await cambiarla(reactivar(c.companiaId));
    sinFuga(await plazo(quien(), b.bloqueoId, dia(7)), 200, 'alargar');
    await confirmado(quien(), lote);
    sinFuga(await agregar(quien(), grupoId, una()), 201, 'agregar');
  });

  it('acortar, liberar, mover y cancelar sí, y los reintentos de antes reciben lo suyo', async () => {
    const { c, p, grupoId, b, lote, ids } = await deEmpresa();
    const { p: confirmada } = await confirmado(quien(), lote);
    await cambiarla(archivar(c.companiaId));
    await sinTocar(async () => {
      sinFuga(await crear(quien(), p), 201, 'repetir la venta');
      sinFuga(await agregar(quien(), grupoId, confirmada), 201, 'repetir la confirmación');
      sinFuga(await apartar(quien(), b), 201, 'repetir lo apartado');
    });
    sinFuga(await plazo(quien(), b.bloqueoId, dia(3)), 200, 'acortar');
    await sinTocar(async () => {
      niega(await plazo(quien(), b.bloqueoId, dia(5), dia(3)), 409, ARCHIVADA, 'volver');
      // Mentir sobre la fecha que se veía no salta el control.
      const miente = await plazo(quien(), b.bloqueoId, dia(5), dia(9));
      niega(miente, 409, 'bloqueo.cambio_entretanto', 'mentir');
    });
    sinFuga(await liberar(quien(), b.bloqueoId), 200, 'liberar');
    const [primera = '', segunda = ''] = ids;
    const { habitacion } = await guardada(primera);
    const alargar = cuerpo(habitacion, [10, 13], { totalVisto: '360000.00' });
    sinFuga(await mover(quien(), primera, alargar), 200, 'cambiar las fechas');
    sinFuga(await cancelar(quien(), segunda), 200, 'cancelar');
  });
});

describe('el convenio', () => {
  let otra: CompaniaPedida;
  let ajeno: PlanPedido;
  beforeAll(async () => {
    otra = await conCompania(admin, { razonSocial: 'Rival Secreta' });
    ajeno = await conConvenio(admin);
    await puesto(admin, otra.companiaId, ajeno.planId);
  });

  it('el de otra empresa, como uno inventado: ni al crear, ni al agregar, ni al confirmar', async () => {
    const { c, grupoId, lote } = await deEmpresa();
    const { grupoId: deNadie } = (await vendido(quien(), tipo.tipoId)).p;
    await sinTocar(async () => {
      const conPlan = (planId: string) => ({ planId, totalVisto: '216000.00' });
      const inventado = await agregar(quien(), grupoId, una(conPlan(randomUUID())));
      const nuevo = pedidoGrupo(habitaciones(tipo.tipoId, 2), {
        ...{ companiaId: c.companiaId, planId: ajeno.planId, totalVisto: DOS_CON_DESCUENTO },
      });
      for (const [que, r] of [
        ['crear', await crear(quien(), nuevo)],
        ['crear sin empresa', await crear(quien(), { ...nuevo, companiaId: null })],
        ['agregar', await agregar(quien(), grupoId, una(conPlan(ajeno.planId)))],
        ['agregar sin empresa', await agregar(quien(), deNadie, una(conPlan(ajeno.planId)))],
        ['confirmar', await confirmar(quien(), lote, 1, conPlan(ajeno.planId))],
      ] as const) {
        niega(r, 409, NO_HAY, que);
        expect(r.json, que).toEqual(inventado.json);
      }
    });
  });

  it('el suyo sirve en los tres caminos, y deja de servir al quitarlo', async () => {
    const c = await conCompania(admin);
    const suyo = await conConvenio(admin);
    await puesto(admin, c.companiaId, suyo.planId);
    const { companiaId } = c;
    const dePlan = { planId: suyo.planId, totalVisto: DOS_CON_DESCUENTO };
    const { p } = await vendido(quien(), tipo.tipoId, 2, { companiaId, ...dePlan });
    const { p: b } = await apartado(quien(), tipo.tipoId, 2, { companiaId });
    const lote = { ...b, tipoId: tipo.tipoId };
    const precio = { planId: suyo.planId, totalVisto: '216000.00' };
    sinFuga(await agregar(quien(), p.grupoId, una(precio)), 201, 'agregar');
    await confirmado(quien(), lote, 1, precio);
    await puesto(admin, companiaId, null);
    await sinTocar(async () => {
      niega(await agregar(quien(), p.grupoId, una(precio)), 409, NO_HAY, 'agregar');
      niega(await confirmar(quien(), lote, 1, precio), 409, NO_HAY, 'confirmar');
    });
    const sueltas = await consultar(
      'SELECT 1 FROM reservas WHERE grupo_id = $1 AND compania_id IS NOT NULL',
      [p.grupoId],
    );
    expect(sueltas).toEqual([]);
  });
});
