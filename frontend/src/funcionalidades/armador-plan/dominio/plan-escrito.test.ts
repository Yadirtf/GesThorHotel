import {
  type Catalogo,
  CATALOGO_VIGENTE,
  type CodigoModulo,
  leerOferta,
  MAXIMO_SEDES,
  type PlanOferta,
} from '@gesthor/catalogo';
import { Dinero } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';

import { planPorDefecto, sumables } from './eleccion';
import { escribirPlanEnUrl, leerPlanDeUrl } from './plan-en-url';
import {
  agregarSede,
  ajustarAlPlan,
  cambiarModulo,
  cotizarEscrito,
  leerHabitaciones,
  PLAN_VACIO,
  quitarSede,
} from './plan-escrito';

const FACTURA = 'facturacion-electronica';
const SERVICIOS = 'servicios';
const POS = 'pos-inventario';

/** El catálogo como quedará al entregar esos módulos. */
function conListos(catalogo: Catalogo, listos: readonly CodigoModulo[]): Catalogo {
  const modulos = catalogo.modulos.map((m) =>
    listos.includes(m.codigo) ? { ...m, estado: 'disponible' as const } : m,
  );
  return { ...catalogo, modulos, buscar: (codigo) => modulos.find((m) => m.codigo === codigo) };
}

const plan = (n: number, cambios: object) => ({
  planId: `${n}`.repeat(8) + '-1111-4111-8111-111111111111',
  nombre: `Plan ${n}`,
  frase: 'Una frase',
  precioHabitacion: '6000.00',
  minimoSede: '99000.00',
  modulos: [],
  recomendado: false,
  ...cambios,
});
const SUELTOS = [
  { modulo: FACTURA, precio: '39000.00' },
  { modulo: SERVICIOS, precio: '20000.00' },
  { modulo: POS, precio: '50000.00' },
  { modulo: 'motor-reservas', precio: '49000.00' },
];
function oferta(planes: readonly object[], sueltos: readonly object[] = SUELTOS) {
  const catalogo = conListos(CATALOGO_VIGENTE, [FACTURA, SERVICIOS, POS]);
  const leida = leerOferta(catalogo, { planes, sueltos });
  if (!leida.ok) throw new Error(JSON.stringify(leida.error));
  return leida.valor;
}
const OFERTA = oferta([
  plan(1, {}),
  plan(2, { modulos: [SERVICIOS] }),
  plan(3, { modulos: ['motor-reservas'] }),
]);
const [BASE, CON_SERVICIOS, EN_CAMINO] = OFERTA.planes as [PlanOferta, PlanOferta, PlanOferta];
const leer = (texto: string | undefined) => leerPlanDeUrl(OFERTA, BASE, texto);
const codigos = (elegido: PlanOferta) => sumables(OFERTA, elegido).map((s) => s.modulo);

describe('qué se puede elegir', () => {
  it('el pedido, si no el recomendado, si no el primero que ya funciona', () => {
    expect(planPorDefecto(OFERTA)).toBe(BASE);
    expect(planPorDefecto(OFERTA, CON_SERVICIOS.planId)).toBe(CON_SERVICIOS);
    expect(planPorDefecto(OFERTA, EN_CAMINO.planId)).toBe(BASE);
    const conRecomendado = oferta([plan(1, {}), plan(2, { recomendado: true })]);
    expect(planPorDefecto(conRecomendado, 'otro')?.nombre).toBe('Plan 2');
    expect(planPorDefecto(oferta([plan(3, { modulos: ['motor-reservas'] })]))).toBeUndefined();
  });

  it('se suma lo que ya funciona y el plan no trae', () => {
    expect(codigos(BASE)).toEqual([FACTURA, SERVICIOS, POS]);
    expect(codigos(CON_SERVICIOS)).toEqual([FACTURA, POS]);
  });

  it('no ofrece un módulo si lo que necesita no se vende', () => {
    const sinServicios = oferta(
      [plan(1, {})],
      SUELTOS.filter((s) => s.modulo !== SERVICIOS),
    );
    expect(sumables(sinServicios, BASE).map((s) => s.modulo)).toEqual([FACTURA]);
  });
});

describe('el precio del plan', () => {
  it.each([
    ['10', 99_000n, 18_810n, 117_810n],
    ['16', 99_000n, 18_810n, 117_810n],
    ['17', 102_000n, 19_380n, 121_380n],
    [`20:${FACTURA}`, 159_000n, 30_210n, 189_210n],
    [`20:${FACTURA},8`, 258_000n, 49_020n, 307_020n],
  ])('%s', (texto, subtotal, iva, total) => {
    expect(cotizarEscrito(OFERTA, BASE, leer(texto))).toMatchObject({
      subtotal: Dinero.dePesos(subtotal),
      iva: Dinero.dePesos(iva),
      total: Dinero.dePesos(total),
    });
  });

  it('sin todas las habitaciones no da un total a medias', () => {
    expect(cotizarEscrito(OFERTA, BASE, PLAN_VACIO)).toEqual({ faltan: [1] });
    expect(cotizarEscrito(OFERTA, BASE, leer('20,,8,'))).toEqual({ faltan: [2, 4] });
  });

  it.each(['', '0', '5001', '-1', '1.5', '1e3', 'x', ' 20'])('«%s» no son habitaciones', (t) => {
    expect(leerHabitaciones(t)).toBeNull();
  });
});

describe('las sedes y sus módulos', () => {
  it('la sede nueva trae lo que ya tienen todas', () => {
    const todas = agregarSede(leer(`20:${FACTURA}`));
    expect(todas.map((s) => s.modulos)).toEqual([[FACTURA], [FACTURA]]);
    expect(agregarSede(leer(`20:${FACTURA},8`))[2]?.modulos).toEqual([]);
  });

  it('un módulo se pone en todas o en una', () => {
    const dos = leer('20,8');
    const en = (cambio: object) =>
      cambiarModulo(OFERTA, BASE, dos, { codigo: FACTURA, puesto: true, ...cambio });
    expect(escribirPlanEnUrl(en({}))).toBe(`20:${FACTURA},8:${FACTURA}`);
    const una = en({ clave: 1 });
    expect(escribirPlanEnUrl(una)).toBe(`20,8:${FACTURA}`);
    const sin = cambiarModulo(OFERTA, BASE, una, { codigo: FACTURA, puesto: false });
    expect(escribirPlanEnUrl(sin)).toBe('20,8');
  });

  it('lo que un módulo necesita entra con él, salvo si el plan ya lo trae', () => {
    const cambio = { codigo: POS, puesto: true };
    const base = cambiarModulo(OFERTA, BASE, leer('20'), cambio);
    expect(base[0]?.modulos.toSorted()).toEqual([POS, SERVICIOS]);
    expect(cambiarModulo(OFERTA, CON_SERVICIOS, leer('20'), cambio)[0]?.modulos).toEqual([POS]);
    // Al pasar de un plan al otro no se cobra dos veces, y al volver no queda a medias.
    const ajustado = ajustarAlPlan(OFERTA, CON_SERVICIOS, base);
    expect(ajustado[0]?.modulos).toEqual([POS]);
    expect(cotizarEscrito(OFERTA, CON_SERVICIOS, ajustado)).not.toHaveProperty('faltan');
    expect(ajustarAlPlan(OFERTA, BASE, ajustado)).toEqual(base);
  });

  it('siempre queda una, y no pasan del máximo', () => {
    expect(quitarSede(PLAN_VACIO, 0)).toBe(PLAN_VACIO);
    const llenas = leer(Array.from({ length: MAXIMO_SEDES + 50 }, () => '1').join(','));
    expect(llenas).toHaveLength(MAXIMO_SEDES);
    expect(agregarSede(llenas)).toBe(llenas);
  });
});

describe('el plan en la dirección', () => {
  it.each(['20', `20:${FACTURA},8`, ',8'])('«%s» va y vuelve igual', (texto) => {
    expect(escribirPlanEnUrl(leer(texto))).toBe(texto);
  });

  it('vacío no ensucia la dirección', () => {
    expect(escribirPlanEnUrl(PLAN_VACIO)).toBeUndefined();
    expect(leer(undefined)).toEqual(PLAN_VACIO);
  });

  it.each([
    ['20:nucleo.inventado.motor-reservas', '20'],
    ['99999,<script>:x', ','],
    [`20:${FACTURA}.${FACTURA}:mas`, `20:${FACTURA}`],
    ['__proto__:constructor', undefined],
  ])('de «%s» queda lo que se vende', (texto, queda) => {
    expect(escribirPlanEnUrl(leer(texto))).toBe(queda);
  });
});
