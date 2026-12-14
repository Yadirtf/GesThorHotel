import { type Dinero, type ErrorDominio, errorDominio } from '@gesthor/dominio';
import { buscarCiclo } from './grafo.js';
import { CODIGO_NUCLEO, CODIGO_VALIDO, type Modulo, type PrecioModulo } from './modulo.js';

export type ErrorCatalogo = ErrorDominio<
  | 'catalogo.version_invalida'
  | 'catalogo.dias_prueba_invalidos'
  | 'catalogo.codigo_invalido'
  | 'catalogo.codigo_repetido'
  | 'catalogo.codigo_retirado'
  | 'catalogo.nucleo_invalido'
  | 'catalogo.precio_invalido'
  | 'catalogo.dependencia_invalida'
  | 'catalogo.ciclo'
>;

const VERSION_VALIDA = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MAXIMO_DIAS_PRUEBA = 90;

const error = (codigo: ErrorCatalogo['codigo'], mensaje: string): ErrorCatalogo =>
  errorDominio(codigo, mensaje);

export function validarEncabezado(
  version: string,
  diasMaximosPrueba: number,
): ErrorCatalogo | null {
  if (!VERSION_VALIDA.test(version)) {
    return error('catalogo.version_invalida', 'La versión debe tener la forma AAAA-MM-DD');
  }
  const diasValidos =
    Number.isSafeInteger(diasMaximosPrueba) &&
    diasMaximosPrueba > 0 &&
    diasMaximosPrueba <= MAXIMO_DIAS_PRUEBA;
  return diasValidos
    ? null
    : error(
        'catalogo.dias_prueba_invalidos',
        `Las pruebas duran de 1 a ${MAXIMO_DIAS_PRUEBA} días`,
      );
}

/** Revisa códigos, núcleo, precios y dependencias. Los mensajes solo nombran códigos ya validados. */
export function validarModulos(
  modulos: readonly Modulo[],
  retirados: readonly string[],
): ErrorCatalogo | null {
  const codigos = new Set<string>();
  for (const modulo of modulos) {
    if (!CODIGO_VALIDO.test(modulo.codigo)) {
      return error('catalogo.codigo_invalido', 'Un código de módulo no es kebab-case');
    }
    if (codigos.has(modulo.codigo)) {
      return error('catalogo.codigo_repetido', `El módulo ${modulo.codigo} está dos veces`);
    }
    if (retirados.includes(modulo.codigo)) {
      return error('catalogo.codigo_retirado', `El código ${modulo.codigo} fue retirado`);
    }
    codigos.add(modulo.codigo);
    if (!precioValido(modulo.precio)) {
      return error('catalogo.precio_invalido', `El precio de ${modulo.codigo} no es válido`);
    }
  }
  return validarNucleo(modulos) ?? validarDependencias(modulos);
}

function validarNucleo(modulos: readonly Modulo[]): ErrorCatalogo | null {
  const nucleos = modulos.filter((m) => m.tipo === 'nucleo');
  const [nucleo] = nucleos;
  const valido =
    nucleos.length === 1 &&
    nucleo?.codigo === CODIGO_NUCLEO &&
    nucleo.estado === 'disponible' &&
    nucleo.dependencias.length === 0 &&
    nucleo.precio.forma === 'por-habitacion';
  return valido
    ? null
    : error(
        'catalogo.nucleo_invalido',
        'Debe haber un solo núcleo, disponible, sin dependencias y con precio por habitación',
      );
}

function validarDependencias(modulos: readonly Modulo[]): ErrorCatalogo | null {
  const porCodigo = new Map(modulos.map((m) => [m.codigo, m]));
  for (const modulo of modulos) {
    for (const codigo of modulo.dependencias) {
      const dependencia = porCodigo.get(codigo);
      const invalida =
        dependencia === undefined ||
        dependencia.tipo === 'nucleo' ||
        (modulo.estado === 'disponible' && dependencia.estado === 'proximamente') ||
        modulo.dependencias.indexOf(codigo) !== modulo.dependencias.lastIndexOf(codigo);
      if (invalida) {
        return error(
          'catalogo.dependencia_invalida',
          `${modulo.codigo} depende de un módulo inexistente, del núcleo, repetido o no disponible`,
        );
      }
    }
  }
  const ciclo = buscarCiclo(new Map(modulos.map((m) => [m.codigo, m.dependencias])));
  return ciclo === null
    ? null
    : error('catalogo.ciclo', `Las dependencias de ${ciclo} forman un ciclo`);
}

function precioValido(precio: PrecioModulo): boolean {
  if (precio.forma === 'fijo') return pesosPositivos(precio.porSede);
  return (
    pesosPositivos(precio.porHabitacion) &&
    pesosPositivos(precio.minimoPorSede) &&
    !precio.minimoPorSede.esMenorQue(precio.porHabitacion)
  );
}

const pesosPositivos = (monto: Dinero): boolean =>
  monto.centavos > 0n && monto.centavos % 100n === 0n;
