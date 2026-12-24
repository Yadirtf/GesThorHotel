import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { GestionarPlanes } from '../../../src/modulos/tarifas/aplicacion/gestionar-planes';
import { type PlanPedido, precioConPlan } from '../../../src/modulos/tarifas/dominio/plan';
import { plan, tarifasEnMemoria, uuid } from './tarifas-en-memoria';

const quien = {
  cuentaId: uuid(900),
  empresaId: uuid(901),
  acceso: { sedeActivaId: uuid(902), sedes: [{ sedeId: uuid(902) }] },
} as unknown as Solicitante;
const pedido = (cambios: Partial<PlanPedido> = {}): PlanPedido => ({
  planId: uuid(1),
  nombre: 'Con desayuno',
  suplemento: '20000',
  descuento: null,
  noReembolsable: false,
  convenio: false,
  ...cambios,
});
const armar = (planes = [] as ReturnType<typeof plan>[]) => {
  const m = tarifasEnMemoria({ planes });
  const caso = new GestionarPlanes(m.repositorio, {
    ahora: () => new Date('2026-12-23T03:00:00Z'),
  });
  const crear = async (p: PlanPedido) => {
    const r = await caso.crear(quien, p);
    return r.ok ? 'ok' : r.error.codigo;
  };
  return { ...m, caso, crear };
};

describe('lo que vale la noche con un plan', () => {
  const pesos = Dinero.dePesos;
  it.each([
    ['suma por persona', 180_000n, 20_000n, null, 2, '220000.00'],
    ['descuenta la noche', 180_000n, null, 10, 2, '162000.00'],
    ['el descuento no toca lo que se suma', 180_000n, 20_000n, 10, 2, '202000.00'],
    ['queda en pesos enteros', 99_999n, null, 33, 1, '66999.00'],
    ['nunca baja de $ 1.000', 1_500n, null, 50, 1, '1000.00'],
  ] as const)('%s', (_, noche, suma, descuento, personas, total) => {
    const ajustes = { suplemento: suma === null ? null : pesos(suma), descuento };
    expect(precioConPlan(pesos(noche), ajustes, personas).aTexto()).toBe(total);
  });
});

describe('gestionar planes', () => {
  it('los convenios tienen su propio tope y no cambian de clase', async () => {
    const llenos = Array.from({ length: 10 }, (_, i) => plan(i + 100));
    const { crear } = armar(llenos);
    const deConvenio = pedido({ convenio: true });
    expect(await crear(pedido())).toBe('plan.tope_alcanzado');
    expect(await crear(deConvenio)).toBe('ok');
    expect(await crear({ ...deConvenio, convenio: false })).toBe('plan.id_en_uso');
    const veinte = Array.from({ length: 20 }, (_, i) => plan(i + 100, { convenio: true }));
    expect(await armar(veinte).crear(deConvenio)).toBe('plan.tope_convenios');
    expect(await armar(veinte).crear(pedido())).toBe('ok');
  });

  it('crea una sola vez aunque se repita, y deja el evento', async () => {
    const { caso, eventos, actual } = armar();
    const p = pedido({ nombre: '  Con   desayuno ', descuento: 5 });
    for (let i = 0; i < 2; i += 1) expect(await caso.crear(quien, p)).toMatchObject({ ok: true });
    expect(actual().planes.map((x) => x.nombre)).toEqual(['Con desayuno']);
    expect(JSON.parse(JSON.stringify(eventos))).toMatchObject([
      { tipo: 'tarifas.plan-creado', carga: { suplemento: '20000.00', descuento: 5 } },
    ]);
  });

  it.each([
    [{ nombre: 'x' }, 'plan.nombre_invalido'],
    [{ nombre: 'x'.repeat(41) }, 'plan.nombre_invalido'],
    [{ nombre: 'Tarifa NO  reembolsable' }, 'plan.nombre_confuso'],
    [{ suplemento: null }, 'plan.sin_ajuste'],
    [{ suplemento: '20' }, 'plan.suplemento_invalido'],
    [{ suplemento: '20000.50' }, 'plan.suplemento_invalido'],
    [{ suplemento: '1000001' }, 'plan.suplemento_invalido'],
    [{ descuento: 0 }, 'plan.descuento_invalido'],
    [{ descuento: 51 }, 'plan.descuento_invalido'],
    [{ descuento: 10.5 }, 'plan.descuento_invalido'],
    [{ descuento: Number.NaN }, 'plan.descuento_invalido'],
    [{ planId: uuid(7), nombre: 'plan 7' }, 'plan.id_en_uso'],
    [{ nombre: 'PLAN 7' }, 'plan.nombre_en_uso'],
  ])('rechaza %j', async (cambios, codigo) => {
    const { crear, eventos } = armar([plan(7)]);
    expect(await crear(pedido(cambios))).toBe(codigo);
    expect(eventos).toEqual([]);
  });

  it('hasta diez activos; archivar uno deja crear otro, incluso con su nombre', async () => {
    const { crear, caso } = armar(Array.from({ length: 10 }, (_, i) => plan(10 + i)));
    expect(await crear(pedido())).toBe('plan.tope_alcanzado');
    expect(await caso.archivar(quien, uuid(10))).toMatchObject({ ok: true });
    expect(await crear(pedido({ nombre: 'Plan 10' }))).toBe('ok');
  });

  it('ajusta solo lo que se dice y no lo deja sin nada', async () => {
    const { caso, eventos } = armar([plan(1)]);
    const con = async (cambios: Parameters<typeof caso.ajustar>[2], id = uuid(1)) => {
      const r = await caso.ajustar(quien, id, cambios);
      return r.ok ? [r.valor.suplemento?.aTexto() ?? null, r.valor.descuento] : r.error.codigo;
    };
    expect(await con({})).toEqual(['20000.00', null]);
    expect(await con({ suplemento: null })).toBe('plan.sin_ajuste');
    expect(eventos).toEqual([]);
    expect(await con({ descuento: 10 })).toEqual(['20000.00', 10]);
    expect(await con({ suplemento: null })).toEqual([null, 10]);
    expect(await con({ descuento: 10 }, uuid(2))).toBe('plan.no_encontrado');
    expect(JSON.parse(JSON.stringify(eventos[1]?.carga))).toEqual({
      planId: uuid(1),
      nombre: 'Plan 1',
      anterior: { suplemento: '20000.00', descuento: 10 },
      nueva: { suplemento: null, descuento: 10 },
    });
  });

  it('archivar otra vez no hace nada más; uno que no existe no se encuentra', async () => {
    const { caso, eventos } = armar([plan(1)]);
    for (let i = 0; i < 2; i += 1) {
      expect(await caso.archivar(quien, uuid(1))).toMatchObject({ ok: true });
    }
    expect(eventos.map((e) => e.tipo)).toEqual(['tarifas.plan-archivado']);
    expect(await caso.archivar(quien, uuid(2))).toMatchObject({
      error: { codigo: 'plan.no_encontrado' },
    });
  });
});
