import { type Porcentaje, type Resultado, exito, fallo } from '@gesthor/dominio';
import { alcanzables } from './grafo.js';
import { CODIGO_NUCLEO, type CodigoModulo, type Modulo } from './modulo.js';
import { type ErrorCatalogo, validarEncabezado, validarModulos } from './validar-catalogo.js';

/** Una versión del catálogo. Publicada, no cambia nunca: un precio nuevo es una versión nueva. */
export interface DefinicionCatalogo {
  /** Fecha desde la que rige, `AAAA-MM-DD`. */
  readonly version: string;
  /** Precios aún sin validar con hoteles (#43). */
  readonly provisional: boolean;
  /** Mientras sea falso, no hay cobro real (#75): la tasa la confirma un contador (ADR-0011). */
  readonly ivaConfirmado: boolean;
  readonly tasaIva: Porcentaje;
  /** Tope de días para pruebas y regalos (#74). */
  readonly diasMaximosPrueba: number;
  readonly modulos: readonly Modulo[];
}

export interface Catalogo extends DefinicionCatalogo {
  readonly nucleo: Modulo;
  buscar(codigo: CodigoModulo): Modulo | undefined;
  /** Dependencias directas e indirectas de un módulo, en el orden del catálogo. */
  dependenciasDe(codigo: CodigoModulo): readonly Modulo[];
  /** Módulos que dependen, directa o indirectamente, de este. En el orden del catálogo. */
  dependientesDe(codigo: CodigoModulo): readonly Modulo[];
}

export function crearCatalogo(
  definicion: DefinicionCatalogo,
  retirados: readonly CodigoModulo[] = [],
): Resultado<Catalogo, ErrorCatalogo> {
  const problema =
    validarEncabezado(definicion.version, definicion.diasMaximosPrueba) ??
    validarModulos(definicion.modulos, retirados);
  if (problema !== null) return fallo(problema);

  const modulos = Object.freeze(definicion.modulos.map(congelarModulo));
  const porCodigo = new Map(modulos.map((m) => [m.codigo, m]));
  const dependientesDirectos = (codigo: CodigoModulo): readonly CodigoModulo[] =>
    modulos.filter((m) => m.dependencias.includes(codigo)).map((m) => m.codigo);
  const enOrden = (codigos: readonly CodigoModulo[]): readonly Modulo[] =>
    modulos.filter((m) => codigos.includes(m.codigo));

  return exito(
    Object.freeze({
      ...definicion,
      modulos,
      nucleo: porCodigo.get(CODIGO_NUCLEO) as Modulo,
      buscar: (codigo: CodigoModulo) => porCodigo.get(codigo),
      dependenciasDe: (codigo: CodigoModulo) =>
        enOrden(alcanzables(codigo, (c) => porCodigo.get(c)?.dependencias ?? [])),
      dependientesDe: (codigo: CodigoModulo) => enOrden(alcanzables(codigo, dependientesDirectos)),
    }),
  );
}

/** Copia congelada en profundidad: nadie cambia un precio ni un estado en tiempo de ejecución. */
const congelarModulo = (modulo: Modulo): Modulo =>
  Object.freeze({
    ...modulo,
    dependencias: Object.freeze([...modulo.dependencias]),
    precio: Object.freeze({ ...modulo.precio }),
  });

/** Para las versiones escritas en el código: un catálogo inválido es un error de programación. */
export function catalogoOFallar(
  definicion: DefinicionCatalogo,
  retirados: readonly CodigoModulo[] = [],
): Catalogo {
  const resultado = crearCatalogo(definicion, retirados);
  if (!resultado.ok) throw new Error(resultado.error.mensaje);
  return resultado.valor;
}
