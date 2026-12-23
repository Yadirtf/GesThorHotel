import { type CodigoModulo, escribirOferta, type Oferta } from '@gesthor/catalogo';
import type { Resultado } from '@gesthor/dominio';

import { type Campos, conPlan, conSueltos, type PlanDelFormulario } from './oferta-editable';

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Lo de la otra pestaña, con solo lo que aquí se tocó puesto encima. */
function combinar<T extends object>(alAbrir: T, aqui: T, ultimo: T): T {
  const tocados = (Object.keys({ ...alAbrir, ...aqui }) as (keyof T)[]).filter(
    (campo) => !igual(alAbrir[campo], aqui[campo]),
  );
  return { ...ultimo, ...Object.fromEntries(tocados.map((campo) => [campo, aqui[campo]])) };
}

const buscar = (oferta: Oferta, planId: string) =>
  escribirOferta(oferta).planes.find((p) => p.planId === planId);

/** null: el plan se quitó en la otra pestaña, y guardarlo lo reviviría. */
export function conPlanEncima(
  alAbrir: Oferta,
  ultimo: Oferta,
  planId: string,
  escrito: PlanDelFormulario,
): Resultado<Oferta, Campos> | null {
  const antes = buscar(alAbrir, planId);
  if (!antes) return conPlan(ultimo, planId, escrito);
  const ahora = buscar(ultimo, planId);
  if (!ahora) return null;
  const leido = conPlan(alAbrir, planId, escrito);
  if (!leido.ok) return leido;
  const aqui = buscar(leido.valor, planId) ?? antes;
  return conPlan(ultimo, planId, combinar(antes, aqui, ahora));
}

export function conSueltosEncima(
  alAbrir: Oferta,
  ultimo: Oferta,
  precios: Readonly<Record<CodigoModulo, string>>,
): Resultado<Oferta, Campos> {
  const leidos = conSueltos(alAbrir, precios);
  if (!leidos.ok) return leidos;
  const porModulo = (oferta: Oferta): Readonly<Record<CodigoModulo, string>> => ({
    ...Object.fromEntries(oferta.catalogo.modulos.map((m) => [m.codigo, ''])),
    ...Object.fromEntries(escribirOferta(oferta).sueltos.map((s) => [s.modulo, s.precio])),
  });
  return conSueltos(
    ultimo,
    combinar(porModulo(alAbrir), porModulo(leidos.valor), porModulo(ultimo)),
  );
}
