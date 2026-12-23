import {
  agregarModulo,
  type CodigoModulo,
  enCamino,
  type ModuloSuelto,
  type Oferta,
  type PlanOferta,
  quitarModulo,
} from '@gesthor/catalogo';

/** Un plan con módulos en camino se muestra, pero no se puede elegir. */
export const seElige = ({ catalogo }: Oferta, { modulos }: PlanOferta): boolean =>
  enCamino(catalogo, modulos).length === 0;

/** El plan pedido o, si no se puede elegir, el recomendado. undefined si hoy no hay ninguno. */
export function planPorDefecto(oferta: Oferta, pedido?: string): PlanOferta | undefined {
  const posibles = oferta.planes.filter((p) => seElige(oferta, p));
  return (
    posibles.find((p) => p.planId === pedido) ?? posibles.find((p) => p.recomendado) ?? posibles[0]
  );
}

/** Lo que se puede sumar hoy al plan: ya funciona, no lo trae, y lo que necesita también se puede tener. */
export function sumables({ catalogo, sueltos }: Oferta, plan: PlanOferta): readonly ModuloSuelto[] {
  const seVende = (codigo: CodigoModulo) =>
    catalogo.buscar(codigo)?.estado === 'disponible' && sueltos.some((s) => s.modulo === codigo);
  return sueltos.filter(
    ({ modulo }) =>
      !plan.modulos.includes(modulo) &&
      seVende(modulo) &&
      catalogo
        .dependenciasDe(modulo)
        .every(({ codigo }) => plan.modulos.includes(codigo) || seVende(codigo)),
  );
}

/** Suma un módulo con lo que necesita, sin repetir lo que el plan ya trae. */
export function sumar(
  oferta: Oferta,
  plan: PlanOferta,
  elegidos: readonly CodigoModulo[],
  codigo: CodigoModulo,
): readonly CodigoModulo[] {
  if (!sumables(oferta, plan).some((s) => s.modulo === codigo)) return elegidos;
  return agregarModulo(oferta.catalogo, elegidos, codigo).filter((c) => !plan.modulos.includes(c));
}

export const restar = quitarModulo;

/** Lo elegido, como queda con este plan. */
export const ajustar = (
  oferta: Oferta,
  plan: PlanOferta,
  elegidos: readonly CodigoModulo[],
): readonly CodigoModulo[] =>
  elegidos.reduce<readonly CodigoModulo[]>((ya, codigo) => sumar(oferta, plan, ya, codigo), []);
