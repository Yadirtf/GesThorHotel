import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { GestionarConvenios } from '../../../src/modulos/tarifas/aplicacion/gestionar-convenios';
import { GestionarPlanes } from '../../../src/modulos/tarifas/aplicacion/gestionar-planes';
import type { Plan } from '../../../src/modulos/tarifas/dominio/tarifario';
import { plan, tarifasEnMemoria, uuid } from './tarifas-en-memoria';

/** Qué tarifa de convenio tiene cada empresa (#92). */
const quien = {
  cuentaId: uuid(900),
  empresaId: uuid(901),
  acceso: { sedeActivaId: uuid(902), sedes: [{ sedeId: uuid(902) }] },
} as unknown as Solicitante;
const [ANDINOS, ARCHIVADA, AJENA] = [uuid(1), uuid(2), uuid(3)];
const PUBLICO = plan(10, { nombre: 'Con desayuno' });
const CORPORATIVA = plan(11, { nombre: 'Corporativa', convenio: true });
const AGENCIAS = plan(12, { nombre: 'Agencias', convenio: true });

const armar = () => {
  const m = tarifasEnMemoria({ planes: [PUBLICO, CORPORATIVA, AGENCIAS] });
  const reloj = { ahora: () => new Date('2026-12-24T03:00:00Z') };
  const caso = new GestionarConvenios(
    m.repositorio,
    (_, id) => Promise.resolve(id === AJENA ? null : { archivada: id === ARCHIVADA }),
    reloj,
  );
  const poner = async (companiaId: string, planId: string | null) => {
    const r = await caso.cambiar(quien, companiaId, planId);
    return r.ok ? (r.valor?.nombre ?? null) : r.error.codigo;
  };
  const tiene = async (companiaId = ANDINOS) => {
    const r = await caso.consultar(quien, companiaId);
    return r.ok ? (r.valor?.nombre ?? null) : r.error.codigo;
  };
  return { ...m, poner, tiene, planes: new GestionarPlanes(m.repositorio, reloj) };
};

describe('la tarifa de convenio de una empresa', () => {
  it('se pone, se cambia y se quita; repetirla no deja otro hecho', async () => {
    const { poner, tiene, eventos } = armar();
    expect(await tiene()).toBeNull();
    expect(await poner(ANDINOS, null)).toBeNull();
    expect(await poner(ANDINOS, CORPORATIVA.planId)).toBe('Corporativa');
    expect(await poner(ANDINOS, CORPORATIVA.planId)).toBe('Corporativa');
    expect(await tiene()).toBe('Corporativa');
    expect(await poner(ANDINOS, AGENCIAS.planId)).toBe('Agencias');
    expect(await poner(ANDINOS, null)).toBeNull();
    const hecho = (previo: Plan | null, nuevo: Plan | null) => ({
      companiaId: ANDINOS,
      planAnteriorId: previo?.planId ?? null,
      planId: nuevo?.planId ?? null,
      anterior: previo?.nombre ?? null,
      nueva: nuevo?.nombre ?? null,
    });
    expect(eventos.map((e) => e.carga)).toEqual([
      hecho(null, CORPORATIVA),
      hecho(CORPORATIVA, AGENCIAS),
      hecho(AGENCIAS, null),
    ]);
  });

  it('solo sirve un plan de convenio activo', async () => {
    const { poner } = armar();
    expect(await poner(ANDINOS, PUBLICO.planId)).toBe('convenio.plan_no_disponible');
    expect(await poner(ANDINOS, uuid(99))).toBe('convenio.plan_no_disponible');
  });

  it('a una ajena, nada; a una archivada solo se le puede quitar', async () => {
    const { poner, tiene } = armar();
    expect(await tiene(AJENA)).toBe('convenio.compania_no_disponible');
    expect(await poner(AJENA, null)).toBe('convenio.compania_no_disponible');
    expect(await poner(ARCHIVADA, CORPORATIVA.planId)).toBe('convenio.compania_no_disponible');
    expect(await poner(ARCHIVADA, null)).toBeNull();
  });

  it('al archivar el plan, quien lo tenía queda sin convenio', async () => {
    const { poner, tiene, planes } = armar();
    await poner(ANDINOS, CORPORATIVA.planId);
    expect(await planes.archivar(quien, CORPORATIVA.planId)).toMatchObject({ ok: true });
    expect(await tiene()).toBeNull();
  });
});
