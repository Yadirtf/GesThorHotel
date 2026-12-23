import { describe, expect, it } from 'vitest';

import type { Oferta } from '@gesthor/catalogo';
import { Dinero } from '@gesthor/dominio';

import { compararOfertas, ejemploAlMes, esSalto } from './cambios';
import {
  conPlan,
  conSueltos,
  interpretar,
  moverPlan,
  PLAN_VACIO,
  sinPlan,
} from './oferta-editable';

const [A, B, C] = ['1', '2', '3'].map((n) => `${n.repeat(8)}-1111-4111-8111-111111111111`) as [
  string,
  string,
  string,
];
const plan = (planId: string, nombre: string, mas = {}) => ({
  planId,
  nombre,
  frase: `Frase de ${nombre}`,
  precioHabitacion: '6000.00',
  minimoSede: '99000.00',
  modulos: [],
  recomendado: planId === A,
  ...mas,
});
function oferta(planes: object[], sueltos: object[] = []): Oferta {
  const leida = interpretar({ planes, sueltos });
  if (!leida.ok) throw new Error(JSON.stringify(leida.error));
  return leida.valor;
}
const pesos = (centavos: bigint) => Dinero.deCentavos(centavos * 100n);
const base = oferta([plan(A, 'Uno'), plan(B, 'Dos')]);
const tipos = (antes: Oferta | null, ahora: Oferta) =>
  compararOfertas(antes, ahora).map((c) => c.tipo);

describe('Qué cambia al publicar', () => {
  it('nada publicado: todo es nuevo; iguales: nada cambia', () => {
    expect(tipos(null, base)).toEqual(['nuevo', 'nuevo']);
    expect(tipos(base, base)).toEqual([]);
  });

  it('agregar o quitar un plan no cuenta como reordenar; intercambiarlos sí', () => {
    expect(tipos(base, oferta([plan(C, 'Tres'), plan(A, 'Uno'), plan(B, 'Dos')]))).toEqual([
      'nuevo',
    ]);
    expect(tipos(base, sinPlan(base, A))).toEqual(['sale']);
    expect(tipos(base, moverPlan(base, A, 1))).toEqual(['orden']);
  });

  it('dice cada dato que cambió y los precios de los módulos aparte', () => {
    const despues = oferta(
      [plan(A, 'Uno', { precioHabitacion: '7000.00', modulos: ['mantenimiento'] }), plan(B, 'Dos')],
      [{ modulo: 'eventos', precio: '30000.00' }],
    );
    const [cambia, suelto] = compararOfertas(base, despues);
    expect(cambia).toMatchObject({
      tipo: 'cambia',
      detalles: [{ que: 'precioHabitacion' }, { que: 'modulos', suma: ['mantenimiento'] }],
    });
    expect(suelto).toMatchObject({ tipo: 'suelto', modulo: 'eventos', antes: null });
  });

  it('un salto es más de la mitad, hacia arriba o hacia abajo', () => {
    const salto = (antes: bigint, ahora: bigint) =>
      esSalto({ antes: pesos(antes), ahora: pesos(ahora) });
    expect([salto(100n, 150n), salto(100n, 151n), salto(100n, 50n), salto(100n, 49n)]).toEqual([
      false,
      true,
      false,
      true,
    ]);
    expect(esSalto({ antes: null, ahora: pesos(1n) })).toBe(false);
  });

  it('el ejemplo respeta el mínimo por sede y suma el IVA', () => {
    expect(ejemploAlMes(base, A, 10).aTexto()).toBe('117810.00');
    expect(ejemploAlMes(base, A, 50).aTexto()).toBe('357000.00');
  });
});

describe('Editar el borrador', () => {
  const escrito = {
    ...PLAN_VACIO,
    nombre: 'Nuevo',
    frase: 'Para probar',
    precioHabitacion: '5000',
    minimoSede: '50000',
  };

  it('un plan editado conserva su lugar; recomendarlo quita la recomendación anterior', () => {
    const r = conPlan(base, B, { ...escrito, recomendado: true });
    expect(r.ok && r.valor.planes.map((p) => [p.planId, p.recomendado])).toEqual([
      [A, false],
      [B, true],
    ]);
    const primero = conPlan(base, A, escrito);
    expect(primero.ok && primero.valor.planes[0]?.nombre).toBe('Nuevo');
  });

  it('un nombre repetido se marca en el plan que se edita', () => {
    const r = conPlan(base, A, { ...escrito, nombre: 'dos' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.error)).toEqual(['nombre']);
  });

  it('un precio aparte inválido se marca en su módulo; en los bordes no se mueve', () => {
    const r = conSueltos(base, { eventos: '30000', mantenimiento: '0', lavanderia: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.error)).toEqual(['mantenimiento']);
    expect(moverPlan(base, A, -1)).toBe(base);
  });
});
