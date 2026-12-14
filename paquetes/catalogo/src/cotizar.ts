import { Dinero, type Porcentaje, type Resultado, exito, fallo } from '@gesthor/dominio';
import { type Catalogo } from './catalogo.js';
import { type CodigoModulo, type Modulo } from './modulo.js';
import { leerPlan } from './leer-plan.js';
import { type ErrorPlan, type Plan, validarPlan } from './validar-plan.js';

/** Cómo salió el precio de una línea, para explicarlo en pantalla sin recalcular. */
export type BaseLinea = 'por-habitacion' | 'minimo-por-sede' | 'fijo';

export interface LineaCotizacion {
  readonly modulo: CodigoModulo;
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
  readonly version: string;
  readonly provisional: boolean;
  readonly ivaConfirmado: boolean;
  readonly sedes: readonly CotizacionSede[];
  readonly subtotal: Dinero;
  readonly tasaIva: Porcentaje;
  readonly iva: Dinero;
  readonly total: Dinero;
}

/**
 * Precio mensual de un plan (ADR-0011). Es la única función que calcula precios: landing, consola,
 * API y cobro la llaman igual. El IVA se calcula una vez sobre el subtotal y se redondea a pesos.
 * Lo que se cobra lo calcula el núcleo con las habitaciones de su inventario, nunca las del cliente.
 */
export function cotizarPlan(catalogo: Catalogo, entrada: Plan): Resultado<Cotizacion, ErrorPlan> {
  const leido = leerPlan(entrada);
  if (!leido.ok) return leido;
  const plan = leido.valor;
  const problema = validarPlan(catalogo, plan);
  if (problema !== null) return fallo(problema);

  const sedes = plan.sedes.map((sede, indice): CotizacionSede => {
    const elegidos = catalogo.modulos.filter((m) => sede.modulos.includes(m.codigo));
    const lineas = [catalogo.nucleo, ...elegidos].map((m) => lineaDe(m, sede.habitaciones));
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
    provisional: catalogo.provisional,
    ivaConfirmado: catalogo.ivaConfirmado,
    sedes,
    subtotal,
    tasaIva: catalogo.tasaIva,
    iva,
    total: subtotal.sumar(iva),
  });
}

function lineaDe(modulo: Modulo, habitaciones: number): LineaCotizacion {
  const { precio } = modulo;
  const comun = { modulo: modulo.codigo, nombre: modulo.nombre };
  if (precio.forma === 'fijo') return { ...comun, base: 'fijo', precio: precio.porSede };
  const porHabitaciones = precio.porHabitacion.multiplicar(BigInt(habitaciones));
  return porHabitaciones.esMenorQue(precio.minimoPorSede)
    ? { ...comun, base: 'minimo-por-sede', precio: precio.minimoPorSede }
    : { ...comun, base: 'por-habitacion', precio: porHabitaciones };
}

const sumar = (montos: readonly Dinero[]): Dinero =>
  montos.reduce((total, monto) => total.sumar(monto), Dinero.cero());
