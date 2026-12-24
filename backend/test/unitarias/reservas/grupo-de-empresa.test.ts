import { describe, expect, it } from 'vitest';
import type { PedidoDeApartar } from '../../../src/modulos/reservas/aplicacion/apartar-habitaciones';
import type { PedidoDeGrupo } from '../../../src/modulos/reservas/aplicacion/vender-grupo';
import { aGrupoDeReserva } from '../../../src/modulos/reservas/presentacion/esquema-grupo-de-reserva';
import { plan } from '../tarifas/tarifas-en-memoria';
import { ANDINOS } from './a-quien-en-memoria';
import { gruposEnMemoria, pedidoGrupo } from './grupos-en-memoria';
import { quien, uuid } from './reservas-en-memoria';

/** Una empresa o agencia responde por el grupo (#246). */
const ARCHIVADA = uuid(402);
const DE_ANDINOS = { responsableId: null, companiaId: ANDINOS };
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);
const mas = {
  habitaciones: [{ reservaId: uuid(803), tipoId: uuid(2), personas: 4 }],
  totalVisto: '800000.00',
};
const apartado: PedidoDeApartar = {
  ...{ bloqueoId: uuid(900), grupoId: uuid(700), responsable: DE_ANDINOS },
  ...{ entrada: '2027-02-10', salida: '2027-02-12', hasta: '2027-02-03' },
  habitaciones: [{ tipoId: uuid(1), cuantas: 1 }],
};

function armar() {
  const m = gruposEnMemoria();
  return {
    ...m,
    crear: async (c: Partial<PedidoDeGrupo> = {}) =>
      codigo(await m.vender.crear(quien, pedidoGrupo({ ...DE_ANDINOS, ...c }))),
    agregar: async (c: Partial<PedidoDeGrupo> = {}) =>
      codigo(await m.vender.agregar(quien, pedidoGrupo({ ...mas, ...c }))),
    apartarle: async (c: Partial<PedidoDeApartar> = {}) =>
      codigo(await m.apartar.ejecutar(quien, { ...apartado, ...c })),
    archivar: () => {
      m.companias[0] = { ...m.companias[0]!, archivada: true };
    },
  };
}

describe('un grupo de una empresa', () => {
  it('la empresa queda en el grupo, no en cada reserva, y se lee con su NIT', async () => {
    const m = armar();
    expect(await m.crear()).toBe('ok');
    expect(m.grupos).toMatchObject([DE_ANDINOS]);
    expect(m.reservas.map((r) => r.companiaId)).toEqual([null, null]);
    const visto = await m.consultar.uno(quien, uuid(700), false);
    expect(visto).toMatchObject({
      valor: {
        responsable: 'Transportes Andinos',
        empresa: { companiaId: ANDINOS, nit: '900123456-8', archivada: false },
        reservas: [{ compania: null, grupo: { responsable: 'Transportes Andinos' } }, {}],
      },
    });
    expect((await m.consultar.vigentes(quien)).grupos).toMatchObject([
      { responsable: 'Transportes Andinos' },
    ]);
    expect(JSON.stringify(m.eventos)).toContain(ANDINOS);
    expect(JSON.stringify(m.eventos)).not.toMatch(/Transportes|900123456/);
  });

  it('con PIN no se dice que responde una empresa; una persona sí', () => {
    const vista = { grupoId: uuid(700), numero: 1, responsable: 'Transportes Andinos' };
    const de = (deCompania: boolean, conPin: boolean) =>
      aGrupoDeReserva({ ...vista, deCompania }, conPin);
    expect(de(true, true)).toEqual({ ...vista, responsable: null });
    expect(de(true, false)).toEqual(vista);
    expect(de(false, true)).toEqual(vista);
  });

  it('una archivada, ajena o inexistente no puede responder', async () => {
    for (const companiaId of [ARCHIVADA, uuid(999)]) {
      const m = armar();
      expect(await m.crear({ companiaId })).toBe('reserva.compania_no_disponible');
      const responsable = { responsableId: null, companiaId };
      expect(await m.apartarle({ responsable })).toBe('reserva.compania_no_disponible');
      expect([m.grupos, m.reservas, m.bloqueos]).toEqual([[], [], []]);
    }
  });

  it('repetir el envío con otra empresa se rechaza', async () => {
    const m = armar();
    await m.crear();
    expect(await m.crear()).toBe('ok');
    expect(await m.crear({ companiaId: ARCHIVADA })).toBe('grupo.id_en_uso');
    expect(await m.crear({ companiaId: null })).toBe('grupo.id_en_uso');
    expect(await m.apartarle({ grupoId: uuid(701) })).toBe('ok');
    const responsable = { responsableId: null, companiaId: ARCHIVADA };
    expect(await m.apartarle({ grupoId: uuid(701), responsable })).toBe('bloqueo.id_en_uso');
    expect(m.reservas).toHaveLength(2);
  });

  it('si la archivan no se le agrega, aparta ni alarga; sí se acorta y se libera', async () => {
    const m = armar();
    await m.crear();
    const suyo = { responsable: undefined };
    expect(await m.apartarle(suyo)).toBe('ok');
    m.archivar();
    expect(await m.agregar()).toBe('grupo.compania_archivada');
    expect(await m.apartarle({ ...suyo, bloqueoId: uuid(901) })).toBe('grupo.compania_archivada');
    const plazo = async (hasta: string) =>
      codigo(
        await m.cambiarApartadas.cambiarPlazo(quien, uuid(900), {
          hasta,
          hastaVista: '2027-02-03',
        }),
      );
    expect(await plazo('2027-02-05')).toBe('grupo.compania_archivada');
    expect(await plazo('2027-02-01')).toBe('ok');
    expect(codigo(await m.cambiarApartadas.liberar(quien, uuid(900)))).toBe('ok');
    expect(await m.consultar.uno(quien, uuid(700), false)).toMatchObject({
      valor: { empresa: { archivada: true } },
    });
    // El envío que ya había entrado sigue valiendo.
    expect(await m.crear()).toBe('ok');
  });

  it('se vende con el convenio de la empresa, también al agregar', async () => {
    const m = armar();
    const planId = uuid(50);
    const deConvenio = { suplemento: null, descuento: 10, convenio: true };
    m.tarifas.planes.push(plan(50, { nombre: 'Andinos', ...deConvenio }));
    expect(await m.crear({ planId, totalVisto: '648000.00' })).toBe('reserva.plan_no_disponible');
    m.convenios.set(ANDINOS, planId);
    expect(await m.crear({ planId, totalVisto: '648000.00' })).toBe('ok');
    expect(await m.agregar({ planId, totalVisto: '720000.00' })).toBe('ok');
    expect(m.reservas.map((r) => r.planId)).toEqual([planId, planId, planId]);
  });
});
