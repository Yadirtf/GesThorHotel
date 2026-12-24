import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { apartado, apartar, masPara, niega, pedidoBloqueo, sinTocar } from './apoyo-bloqueos';
import { limpiar } from './apoyo-cambios';
import {
  archivar,
  type CompaniaPedida,
  conCompania,
  sinFuga,
  vaciarCompanias,
} from './apoyo-companias';
import type { TipoSembrado } from './apoyo-disponibilidad';
import { personalCon } from './apoyo-estados';
import {
  agregar,
  crear,
  GRUPOS,
  habitaciones,
  pedidoGrupo,
  porTurnos,
  vendido,
  venta,
  ver,
} from './apoyo-grupos';
import { limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { gerentes } from './apoyo-planes';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Qué empresa puede responder por un grupo (#246): solo una propia y activa, nunca junto a una persona. */
const { hotelA } = inject('entorno');
let personal: Empleado[];
let tipo: TipoSembrado;
let admin: Llamar;
let deB: Llamar;
let mia: CompaniaPedida;
let ajena: CompaniaPedida;
let huespedId: string;
const quien = porTurnos(() => personal);

usarIpsDesde(21248);
beforeAll(async () => {
  await limpiar();
  await limpiarHuespedes();
  await vaciarCompanias();
  tipo = await enVenta(await como('dueno'), 24);
  personal = await recepcionistas(8);
  admin = (await gerentes(1))[0]?.llamar ?? (await como('dueno'));
  deB = await como('dueno', 'hotelB');
  mia = await conCompania(admin, { razonSocial: 'Viajes Propios' });
  ajena = await conCompania(deB, { razonSocial: 'Secreto Del Vecino' });
  ({ huespedId } = await registrar(quien(), await ponerContacto('hotelA')));
});
afterAll(async () => {
  await despedir();
  await limpiar();
  await limpiarHuespedes();
  await vaciarCompanias();
});

const grupoDe = (cambios = {}) => pedidoGrupo(habitaciones(tipo.tipoId, 2), cambios);
const lote = (cambios = {}) => pedidoBloqueo(tipo.tipoId, 1, cambios);
/** Crear y apartar para un grupo nuevo, con lo mismo. */
const lasDos = async (cambios: object): Promise<[string, Respuesta][]> => [
  ['crear', await crear(quien(), grupoDe(cambios))],
  ['apartar', await apartar(quien(), lote(cambios))],
];

describe('empresas que no se pueden usar', () => {
  it('de otro hotel, archivada, inventada o el id de otra cosa: el mismo 409 y nada queda', async () => {
    const vieja = await conCompania(admin, { razonSocial: 'Secreto Archivado' });
    sinFuga(await admin('POST', archivar(vieja.companiaId)), 204, 'archivar');
    await sinTocar(async () => {
      const [, inventada] = (await lasDos({ companiaId: randomUUID() }))[0] ?? [];
      for (const companiaId of [
        ...[ajena.companiaId, ajena.companiaId.toUpperCase(), vieja.companiaId],
        ...[hotelA.empresaId, tipo.tipoId, huespedId],
      ])
        for (const [que, r] of await lasDos({ companiaId })) {
          niega(r, 409, 'reserva.compania_no_disponible', `${que} ${companiaId}`);
          expect(r.json, que).toEqual(inventada?.json);
        }
    });
  });

  it('con datos que además fallan, la ajena responde lo mismo que la inventada', () =>
    sinTocar(async () => {
      for (const cambios of [
        { totalVisto: '1.00' },
        { planId: randomUUID() },
        { entrada: 'x' },
        { habitaciones: habitaciones(randomUUID(), 2) },
      ]) {
        const [a, b] = [
          await crear(quien(), grupoDe({ ...cambios, companiaId: ajena.companiaId })),
          await crear(quien(), grupoDe({ ...cambios, companiaId: randomUUID() })),
        ];
        expect([a.estado, a.json], JSON.stringify(cambios)).toEqual([b.estado, b.json]);
        expect(a.estado).toBeLessThan(500);
      }
    }));

  it('el mismo id en los dos hoteles: cada uno ve la suya', async () => {
    const { companiaId } = await conCompania(deB, { razonSocial: 'Gemela De B' });
    await conCompania(admin, { companiaId, razonSocial: 'Gemela De A' });
    sinFuga(await deB('POST', archivar(companiaId)), 204, 'archivar la de B');
    const { p, r } = await vendido(quien(), tipo.tipoId, 2, { companiaId });
    expect(r.json).toMatchObject({ responsable: 'Gemela De A', empresa: { archivada: false } });
    for (const x of [await ver(deB, p.grupoId), await deB('GET', GRUPOS)])
      expect(x.texto).not.toMatch(/Gemela/);
  });
});

describe('una persona y una empresa a la vez', () => {
  const juntas = () => ({ responsableId: huespedId, companiaId: mia.companiaId });
  it('crear: 400 en la empresa', () =>
    sinTocar(async () => {
      const r = await crear(quien(), grupoDe(juntas()));
      sinFuga(r, 400, 'crear');
      expect(Object.keys(r.json?.campos ?? {})).toEqual(['companiaId']);
    }));

  it('apartar para un grupo nuevo: 400 en la empresa, nunca un 500', () =>
    sinTocar(async () => {
      const r = await apartar(quien(), lote(juntas()));
      sinFuga(r, 400, 'apartar');
      expect(Object.keys(r.json?.campos ?? {})).toEqual(['companiaId']);
    }));
});

describe('un grupo que ya existe', () => {
  it('ni al agregar ni al apartar se le cambia la empresa', async () => {
    const { p } = await vendido(quien(), tipo.tipoId, 2, { companiaId: mia.companiaId });
    const { companiaId } = await conCompania(admin);
    await sinTocar(async () => {
      const una = venta(habitaciones(tipo.tipoId, 1), { companiaId });
      sinFuga(await agregar(quien(), p.grupoId, una), 400, 'agregar');
      for (const cambios of [
        { companiaId },
        { companiaId: mia.companiaId },
        { responsableId: null },
      ])
        niega(
          await apartar(quien(), masPara(p.grupoId, tipo.tipoId, 1, cambios)),
          409,
          'grupo.id_en_uso',
        );
    });
    expect((await ver(quien(), p.grupoId)).json?.responsable).toBe('Viajes Propios');
  });

  it('repetir con otra empresa, sin ella o con una persona: 409; igual, lo mismo que la primera vez', async () => {
    const { p, r } = await vendido(quien(), tipo.tipoId, 2, { companiaId: mia.companiaId });
    const { p: b } = await apartado(quien(), tipo.tipoId, 1, { companiaId: mia.companiaId });
    const { companiaId } = await conCompania(admin);
    await sinTocar(async () => {
      for (const cambios of [
        ...[{ companiaId }, { companiaId: null }, { companiaId: ajena.companiaId }],
        { companiaId: null, responsableId: huespedId },
      ]) {
        const muestra = JSON.stringify(cambios);
        niega(await crear(quien(), { ...p, ...cambios }), 409, 'grupo.id_en_uso', muestra);
        niega(await apartar(quien(), { ...b, ...cambios }), 409, 'bloqueo.id_en_uso', muestra);
      }
      expect((await crear(quien(), p)).json).toEqual(r.json);
      sinFuga(await apartar(quien(), b), 201, 'repetir lo apartado');
    });
  });
});

describe('sin permiso', () => {
  it('camarera, mantenimiento, contador y el otro hotel: ni la ponen ni la ven', async () => {
    const { p } = await vendido(quien(), tipo.tipoId, 2, { companiaId: mia.companiaId });
    const cuerpo = { companiaId: mia.companiaId };
    await sinTocar(async () => {
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador'] as const) {
        const { llamar } = await personalCon(rol);
        for (const r of [
          await crear(llamar, grupoDe(cuerpo)),
          await apartar(llamar, lote(cuerpo)),
          await ver(llamar, p.grupoId),
        ])
          sinFuga(r, 403, rol);
      }
      niega(await ver(deB, p.grupoId), 404, 'grupo.no_encontrado');
    });
  });
});
