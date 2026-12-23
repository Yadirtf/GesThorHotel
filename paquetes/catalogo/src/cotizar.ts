import { Dinero, type Porcentaje, type Resultado, exito } from '@gesthor/dominio';
import { type CodigoModulo } from './modulo.js';
import { leerPlan } from './leer-plan.js';
import { type Oferta, type PlanOferta } from './oferta.js';
import { type ErrorPlan, type Plan, validarPlan } from './validar-plan.js';

/** Cómo salió el precio de una línea, para explicarlo en pantalla sin recalcular. */
export type BaseLinea = 'por-habitacion' | 'minimo-por-sede' | 'fijo';

export interface LineaCotizacion {
  /** null en la primera, que es la del plan. */
  readonly modulo: CodigoModulo | null;
  /** Del plan o del módulo. */
  readonly nombre: string;
  readonly base: BaseLinea;
  readonly precio: Dinero;
}

export interface CotizacionSede {
  /** La referencia que mandó el llamador para esta sede, si mandó una. */
  readonly referencia?: string;
  /** Posición de la sede en el plan, desde 1. */
  readonly numero: number;
  readonly habitaciones: number;
  readonly lineas: readonly LineaCotizacion[];
  readonly subtotal: Dinero;
}

export interface Cotizacion {
  /** Versión del catálogo. */
  readonly version: string;
  readonly planId: string;
  readonly ivaConfirmado: boolean;
  readonly sedes: readonly CotizacionSede[];
  readonly subtotal: Dinero;
  readonly tasaIva: Porcentaje;
  readonly iva: Dinero;
  readonly total: Dinero;
}

/**
 * Precio mensual de un plan de la oferta (ADR-0011, ADR-0020). Es la única función que calcula precios: landing, consola,
 * API y cobro la llaman igual. El IVA se calcula una vez sobre el subtotal y se redondea a pesos.
 * Con `conLoQueViene` cotiza también lo que aún no se puede contratar: solo para mostrarlo en la consola.
 * Lo que se cobra lo calcula el núcleo con las habitaciones de su inventario, nunca las del cliente.
 */
export function cotizarPlan(
  oferta: Oferta,
  entrada: Plan,
  { conLoQueViene = false }: { readonly conLoQueViene?: boolean } = {},
): Resultado<Cotizacion, ErrorPlan> {
  const { catalogo } = oferta;
  const leido = leerPlan(entrada);
  if (!leido.ok) return leido;
  const plan = leido.valor;
  const elegido = validarPlan(oferta, plan, { conLoQueViene });
  if (!elegido.ok) return elegido;

  const sedes = plan.sedes.map((sede, indice): CotizacionSede => {
    const lineas = [
      lineaDelPlan(elegido.valor, sede.habitaciones),
      ...lineasSueltas(oferta, sede.modulos),
    ];
    return {
      ...(sede.referencia === undefined ? {} : { referencia: sede.referencia }),
      numero: indice + 1,
      habitaciones: sede.habitaciones,
      lineas,
      subtotal: sumar(lineas.map((l) => l.precio)),
    };
  });
  const subtotal = sumar(sedes.map((s) => s.subtotal));
  const iva = subtotal.porcentaje(catalogo.tasaIva).redondearAPesos();

  return exito({
    version: catalogo.version,
    planId: elegido.valor.planId,
    ivaConfirmado: catalogo.ivaConfirmado,
    sedes,
    subtotal,
    tasaIva: catalogo.tasaIva,
    iva,
    total: subtotal.sumar(iva),
  });
}

function lineaDelPlan(plan: PlanOferta, habitaciones: number): LineaCotizacion {
  const { nombre, precioHabitacion, minimoSede } = plan;
  const porHabitaciones = precioHabitacion.multiplicar(BigInt(habitaciones));
  return porHabitaciones.esMenorQue(minimoSede)
    ? { modulo: null, nombre, base: 'minimo-por-sede', precio: minimoSede }
    : { modulo: null, nombre, base: 'por-habitacion', precio: porHabitaciones };
}

/** En el orden del catálogo. */
const lineasSueltas = (
  { catalogo, sueltos }: Oferta,
  pedidos: readonly CodigoModulo[],
): readonly LineaCotizacion[] =>
  catalogo.modulos.flatMap(({ codigo, nombre }) =>
    sueltos
      .filter((s) => s.modulo === codigo && pedidos.includes(codigo))
      .map(({ precio }) => ({ modulo: codigo, nombre, base: 'fijo' as const, precio })),
  );

const sumar = (montos: readonly Dinero[]): Dinero =>
  montos.reduce((total, monto) => total.sumar(monto), Dinero.cero());
