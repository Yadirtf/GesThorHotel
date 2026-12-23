import { type Dinero } from '@gesthor/dominio';
import { type Catalogo } from './catalogo.js';
import { type CodigoModulo } from './modulo.js';

/** Un plan que se vende: el núcleo con su precio por habitación y los módulos que ya trae. */
export interface PlanOferta {
  /** Lo crea la consola y no cambia entre publicaciones: lo contratado apunta a él. */
  readonly planId: string;
  readonly nombre: string;
  readonly frase: string;
  /** Al mes, sin IVA, en pesos enteros. */
  readonly precioHabitacion: Dinero;
  readonly minimoSede: Dinero;
  /** Opcionales incluidos, con sus dependencias y en el orden del catálogo. */
  readonly modulos: readonly CodigoModulo[];
  readonly recomendado: boolean;
}

/** Un módulo que se puede sumar a un plan que no lo trae, por sede y al mes. */
export interface ModuloSuelto {
  readonly modulo: CodigoModulo;
  readonly precio: Dinero;
}

/**
 * Lo que se vende y a cuánto (ADR-0020). El catálogo dice qué sabe hacer el software; la oferta la escribe el dueño
 * del producto en la consola. Los planes van en el orden en que se muestran.
 */
export interface Oferta {
  readonly catalogo: Catalogo;
  readonly planes: readonly PlanOferta[];
  readonly sueltos: readonly ModuloSuelto[];
}

/** La oferta como viaja y se guarda: el dinero, en texto decimal exacto. */
export interface OfertaEscrita {
  readonly planes: readonly PlanEscritoOferta[];
  readonly sueltos: readonly { readonly modulo: CodigoModulo; readonly precio: string }[];
}
export interface PlanEscritoOferta extends Omit<PlanOferta, 'precioHabitacion' | 'minimoSede'> {
  readonly precioHabitacion: string;
  readonly minimoSede: string;
}

export const LIMITES_OFERTA = Object.freeze({
  planes: 6,
  nombre: { minimo: 2, maximo: 30 },
  frase: { minimo: 2, maximo: 90 },
  /** En pesos. Atajan un cero de más o de menos. */
  precioHabitacion: { minimo: 1_000n, maximo: 100_000n },
  minimoSede: { minimo: 1_000n, maximo: 5_000_000n },
  suelto: { minimo: 1_000n, maximo: 5_000_000n },
});

export const escribirOferta = ({ planes, sueltos }: Oferta): OfertaEscrita => ({
  planes: planes.map((p) => ({
    ...p,
    precioHabitacion: p.precioHabitacion.aTexto(),
    minimoSede: p.minimoSede.aTexto(),
  })),
  sueltos: sueltos.map(({ modulo, precio }) => ({ modulo, precio: precio.aTexto() })),
});

/** Los módulos del plan que la app todavía no trae: mientras haya alguno, se muestra pero no se contrata. */
export const enCamino = (
  catalogo: Catalogo,
  modulos: readonly CodigoModulo[],
): readonly CodigoModulo[] =>
  modulos.filter((codigo) => catalogo.buscar(codigo)?.estado !== 'disponible');
