import { DATOS_DIVIPOLA } from './datos-divipola';

/** Departamento de Colombia con su código DIVIPOLA de dos dígitos (por ejemplo, '86'). */
export interface Departamento {
  readonly codigo: string;
  readonly nombre: string;
}

/** Municipio con su código DIVIPOLA de cinco dígitos (por ejemplo, '86885'). */
export interface Municipio {
  readonly codigo: string;
  readonly nombre: string;
}

interface Lugar {
  readonly departamento: Departamento;
  readonly municipios: readonly Municipio[];
}

const orden = new Intl.Collator('es-CO', { sensitivity: 'base' });

/** La capital (código terminado en 001) va primero; el resto, en orden alfabético. */
function capitalPrimero(a: Municipio, b: Municipio): number {
  const capital = Number(b.codigo.endsWith('001')) - Number(a.codigo.endsWith('001'));
  return capital === 0 ? orden.compare(a.nombre, b.nombre) : capital;
}

const LUGARES: readonly Lugar[] = DATOS_DIVIPOLA.map(([codigo, nombre, municipios]) => ({
  departamento: { codigo, nombre },
  municipios: municipios
    .split('|')
    .map((municipio) => ({
      codigo: codigo + municipio.slice(0, 3),
      nombre: municipio.slice(4),
    }))
    .sort(capitalPrimero),
})).sort((a, b) => orden.compare(a.departamento.nombre, b.departamento.nombre));

const POR_DEPARTAMENTO = new Map(LUGARES.map((lugar) => [lugar.departamento.codigo, lugar]));

/** Los 33 departamentos (incluido Bogotá, D.C.), en orden alfabético. */
export const DEPARTAMENTOS: readonly Departamento[] = LUGARES.map((lugar) => lugar.departamento);

/** Municipios de un departamento, la capital primero; vacío si el código no existe. */
export function municipiosDe(codigoDepartamento: string): readonly Municipio[] {
  return POR_DEPARTAMENTO.get(codigoDepartamento)?.municipios ?? [];
}

/**
 * Nombre del lugar para guardar y mostrar: "Villagarzón, Putumayo". Bogotá ya lleva su
 * departamento en el nombre, así que queda "Bogotá, D.C.". `undefined` si el municipio no
 * pertenece a ese departamento.
 */
export function nombreLugar(
  codigoDepartamento: string,
  codigoMunicipio: string,
): string | undefined {
  const lugar = POR_DEPARTAMENTO.get(codigoDepartamento);
  const municipio = lugar?.municipios.find((candidato) => candidato.codigo === codigoMunicipio);
  if (!lugar || !municipio) return undefined;
  const departamento = lugar.departamento.nombre;
  return municipio.nombre === departamento ? departamento : `${municipio.nombre}, ${departamento}`;
}
