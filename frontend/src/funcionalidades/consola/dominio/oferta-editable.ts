import {
  CATALOGO_VIGENTE,
  type CodigoModulo,
  escribirOferta,
  leerOferta,
  type Oferta,
  type OfertaEscrita,
  type PlanOferta,
  quitarModulo,
} from '@gesthor/catalogo';
import { exito, fallo, type Resultado } from '@gesthor/dominio';

/** Lo que se ve al abrir la consola: el borrador y lo que ya vio el público. */
export interface EstadoOferta {
  /** La del borrador: si otra pestaña lo cambió, no se guarda encima. */
  readonly revision: number;
  readonly borrador: Oferta;
  /** oferta null: se publicó, pero trae algo que el catálogo de hoy ya no conoce. */
  readonly publicada: { readonly oferta: Oferta | null; readonly publicadaEn: Date } | null;
}

export type ErrorConsola =
  | { readonly tipo: 'datos'; readonly campos: Campos }
  /** El borrador cambió en otra pestaña. */
  | { readonly tipo: 'cambio' }
  | { readonly tipo: 'rechazada'; readonly mensaje: string }
  | { readonly tipo: 'sin-permiso' }
  | { readonly tipo: 'sin-sesion' }
  /** Se envió, pero no se sabe si quedó. */
  | { readonly tipo: 'sin-respuesta' }
  | { readonly tipo: 'sin-conexion' }
  | { readonly tipo: 'inesperado' };
export type Campos = Readonly<Record<string, string>>;
export type Respuesta<T> = Promise<Resultado<T, ErrorConsola>>;

/** Un plan como se va llenando: los precios, solo con sus cifras. */
export interface PlanDelFormulario {
  readonly nombre: string;
  readonly frase: string;
  readonly precioHabitacion: string;
  readonly minimoSede: string;
  readonly modulos: readonly CodigoModulo[];
  readonly recomendado: boolean;
}
export const PLAN_VACIO: PlanDelFormulario = {
  nombre: '',
  frase: '',
  precioHabitacion: '',
  minimoSede: '',
  modulos: [],
  recomendado: false,
};

/** De la API o de la pantalla, siempre con las reglas del catálogo. */
export const interpretar = (recibida: unknown) => leerOferta(CATALOGO_VIGENTE, recibida);

/** Un borrador de antes de que cambiara el catálogo: sin lo que ya no existe y con lo que cada módulo ahora necesita. */
export function ponerAlDia({ planes, sueltos }: OfertaEscrita): OfertaEscrita {
  const existe = (codigo: CodigoModulo) => CATALOGO_VIGENTE.buscar(codigo)?.tipo === 'opcional';
  return {
    planes: planes.map((plan) => ({
      ...plan,
      modulos: plan.modulos
        .filter(existe)
        .reduce<readonly CodigoModulo[]>(
          (van, codigo) => (van.includes(codigo) ? van : alternarModulo(van, codigo)),
          [],
        ),
    })),
    sueltos: sueltos.filter((s) => existe(s.modulo)),
  };
}

const VACIOS = {
  nombre: 'Escribe el nombre del plan',
  frase: 'Escribe una frase',
  precioHabitacion: 'Escribe el precio por habitación',
  minimoSede: 'Escribe el mínimo por sede',
} as const;
const vacios = (escrito: PlanDelFormulario): Campos =>
  Object.fromEntries(
    Object.entries(VACIOS).filter(([campo]) => !escrito[campo as keyof typeof VACIOS].trim()),
  );

/** El borrador con este plan puesto en su lugar (o al final, si es nuevo); o qué hay que corregir en él. */
export function conPlan(
  borrador: Oferta,
  planId: string,
  escrito: PlanDelFormulario,
): Resultado<Oferta, Campos> {
  const { planes, sueltos } = escribirOferta(borrador);
  // Recomendar uno deja de recomendar el anterior.
  const otros = planes
    .filter((p) => p.planId !== planId)
    .map((p) => ({ ...p, recomendado: p.recomendado && !escrito.recomendado }));
  // Va de último para que un nombre repetido se marque en este plan y no en el otro.
  const leida = interpretar({ planes: [...otros, { ...escrito, planId }], sueltos });
  if (!leida.ok) {
    const inicio = `planes.${otros.length}.`;
    return fallo({
      ...Object.fromEntries(leida.error.map((p) => [p.campo.replace(inicio, ''), p.mensaje])),
      ...vacios(escrito),
    });
  }
  const lugar = planes.findIndex((p) => p.planId === planId);
  const suyo = leida.valor.planes.at(-1) as PlanOferta;
  const resto = leida.valor.planes.slice(0, -1);
  return exito({
    ...leida.valor,
    planes: lugar < 0 ? [...resto, suyo] : resto.toSpliced(lugar, 0, suyo),
  });
}

export const sinPlan = (borrador: Oferta, planId: string): Oferta => ({
  ...borrador,
  planes: borrador.planes.filter((p) => p.planId !== planId),
});

/** Un lugar antes (-1) o después (1). */
export function moverPlan(borrador: Oferta, planId: string, pasos: -1 | 1): Oferta {
  const desde = borrador.planes.findIndex((p) => p.planId === planId);
  const hasta = desde + pasos;
  const plan = borrador.planes[desde];
  if (!plan || hasta < 0 || hasta >= borrador.planes.length) return borrador;
  return { ...borrador, planes: borrador.planes.toSpliced(desde, 1).toSpliced(hasta, 0, plan) };
}

/** Los precios de los módulos sueltos, en cifras. Uno vacío no se vende aparte. */
export function conSueltos(
  borrador: Oferta,
  precios: Readonly<Record<CodigoModulo, string>>,
): Resultado<Oferta, Campos> {
  const sueltos = Object.entries(precios)
    .filter(([, precio]) => precio !== '')
    .map(([modulo, precio]) => ({ modulo, precio }));
  const leida = interpretar({ planes: escribirOferta(borrador).planes, sueltos });
  return leida.ok
    ? leida
    : fallo(
        Object.fromEntries(
          leida.error.map(({ campo, mensaje }) => {
            const lugar = /^sueltos\.(\d+)\./.exec(campo)?.[1];
            return [sueltos[Number(lugar)]?.modulo ?? campo, mensaje];
          }),
        ),
      );
}

/** Marca o desmarca un módulo con lo que necesita o lo que depende de él. También los que están en camino. */
export function alternarModulo(
  modulos: readonly CodigoModulo[],
  codigo: CodigoModulo,
): readonly CodigoModulo[] {
  if (modulos.includes(codigo)) return quitarModulo(CATALOGO_VIGENTE, modulos, codigo);
  const necesita = CATALOGO_VIGENTE.dependenciasDe(codigo).map((m) => m.codigo);
  return [...new Set([...modulos, ...necesita, codigo])];
}

export const escribir = (oferta: Oferta): OfertaEscrita => escribirOferta(oferta);
export type { OfertaEscrita };
