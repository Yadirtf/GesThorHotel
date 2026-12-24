import { Dinero, exito, fallo, porcentajeDePuntos, type Resultado } from '@gesthor/dominio';
import { leerTextoVisible } from '../../../compartido/dominio/nombre-persona';
import { type CodigoErrorTarifas, type ErrorTarifas, errorTarifas } from './errores-tarifas';
import { leerPrecio } from './leer-precio';
import { mismoMonto } from './precio-por-personas';
import {
  MAXIMO_CONVENIOS,
  MAXIMO_PLANES,
  MAYOR_DESCUENTO,
  MAYOR_SUPLEMENTO_PESOS,
  type Plan,
  PRECIO_MINIMO_PESOS,
} from './tarifario';

/** Como llegan, sin validar. null: sin ese ajuste. */
export interface AjustesPedidos {
  readonly suplemento: string | null;
  readonly descuento: number | null;
}
export interface PlanPedido extends AjustesPedidos {
  readonly planId: string;
  readonly nombre: string;
  readonly noReembolsable: boolean;
  readonly convenio: boolean;
}
type Ajustes = Pick<Plan, 'suplemento' | 'descuento'>;

const MAYOR_SUPLEMENTO = Dinero.dePesos(MAYOR_SUPLEMENTO_PESOS);
const NOCHE_MINIMA = Dinero.dePesos(PRECIO_MINIMO_PESOS);
const falla = (codigo: CodigoErrorTarifas) => fallo(errorTarifas(codigo));

/**
 * Lo que vale una noche con el plan: primero el descuento, en pesos enteros, y después lo que suma cada persona. El
 * descuento nunca la baja del precio más bajo que se puede poner.
 */
export function precioConPlan(noche: Dinero, plan: Ajustes, personas: number): Dinero {
  const conDescuento =
    plan.descuento === null ? noche : noche.restar(descuentoDe(noche, plan.descuento));
  const base = conDescuento.esMenorQue(NOCHE_MINIMA) ? NOCHE_MINIMA : conDescuento;
  return plan.suplemento === null
    ? base
    : base.sumar(plan.suplemento.multiplicar(BigInt(personas)));
}

const descuentoDe = (noche: Dinero, puntos: number): Dinero =>
  noche.porcentaje(porcentajeDePuntos(BigInt(puntos))).redondearAPesos();

export const porNombre = (planes: readonly Plan[]): readonly Plan[] =>
  [...planes].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

/** `repetido`: el mismo id con los mismos datos, un reintento que no crea otro. */
export function validarPlanNuevo(
  pedido: PlanPedido,
  activos: readonly Plan[],
): Resultado<{ readonly plan: Plan; readonly repetido: boolean }, ErrorTarifas> {
  // Primero NFC: el largo se cuenta igual que en la base.
  const nombre = leerTextoVisible(pedido.nombre.normalize('NFC'), { minimo: 2, maximo: 40 });
  if (nombre === null) return falla('plan.nombre_invalido');
  // Recepción cree lo que lee: el nombre no puede prometer lo contrario de la condición, y ninguno se cambia después.
  if (!pedido.noReembolsable && /no\s+reembolsable/i.test(nombre)) {
    return falla('plan.nombre_confuso');
  }
  const ajustes = leerAjustes(pedido);
  if (!ajustes.ok) return ajustes;
  const { planId, noReembolsable, convenio } = pedido;
  const plan: Plan = { planId, nombre, ...ajustes.valor, noReembolsable, convenio };
  const previo = activos.find((p) => p.planId === planId);
  if (previo) {
    const igual =
      previo.nombre === nombre &&
      previo.noReembolsable === noReembolsable &&
      previo.convenio === convenio;
    return igual && mismosAjustes(previo, plan)
      ? exito({ plan: previo, repetido: true })
      : falla('plan.id_en_uso');
  }
  if (activos.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase())) {
    return falla('plan.nombre_en_uso');
  }
  // Cada clase tiene su tope: los convenios no le quitan lugar a lo que se ofrece a todos.
  const deSuClase = activos.filter((p) => p.convenio === convenio).length;
  if (deSuClase >= (convenio ? MAXIMO_CONVENIOS : MAXIMO_PLANES)) {
    return falla(convenio ? 'plan.tope_convenios' : 'plan.tope_alcanzado');
  }
  return exito({ plan, repetido: false });
}

export function leerAjustes(pedidos: AjustesPedidos): Resultado<Ajustes, ErrorTarifas> {
  const { descuento } = pedidos;
  const suplemento = pedidos.suplemento === null ? null : leerPrecio(pedidos.suplemento);
  if (
    pedidos.suplemento !== null &&
    (suplemento === null || suplemento.esMayorQue(MAYOR_SUPLEMENTO))
  ) {
    return falla('plan.suplemento_invalido');
  }
  if (descuento !== null && !esDescuento(descuento)) return falla('plan.descuento_invalido');
  if (suplemento === null && descuento === null) return falla('plan.sin_ajuste');
  return exito({ suplemento, descuento });
}

const esDescuento = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= MAYOR_DESCUENTO;

export const mismosAjustes = (a: Ajustes, b: Ajustes): boolean =>
  a.descuento === b.descuento && mismoMonto(a.suplemento, b.suplemento);
