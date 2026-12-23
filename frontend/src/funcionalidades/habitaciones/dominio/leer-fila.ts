import type { FilaEscrita } from './columnas';
import type { FilaPorCrear } from './importacion';
import type { Inventario } from './inventario';
import { leerNumero } from './numeros';
import { clave, limpiar, resolverPiso } from './resolver-piso';

/** Lo que se entendió de una fila y todo lo que hay por corregir en ella. */
export interface FilaLeida extends Omit<FilaPorCrear, 'numero'> {
  readonly numero: string | null;
  /** Ya está en la sede: no se toca, y lo demás que diga la fila no importa. */
  readonly existe: boolean;
  readonly tipoFaltante: string | null;
  readonly errores: readonly string[];
}

const cita = (texto: string): string => `«${texto.length > 30 ? `${texto.slice(0, 30)}…` : texto}»`;

function errorDeNumero({ numero }: FilaEscrita): string {
  if (numero.esFecha) {
    return 'Excel convirtió el número en fecha. Pon la celda en formato Texto y escríbelo otra vez.';
  }
  const escrito = limpiar(numero.texto);
  return escrito === ''
    ? 'falta el número.'
    : `${cita(escrito)} no sirve. Usa letras, números, espacios o guiones, hasta 20 caracteres.`;
}

/** El mismo tope con el que se crea un tipo. */
const MAXIMO_TIPO = 60;

function errorDeTipo(tipo: string): string | null {
  if (tipo === '') return 'falta el tipo.';
  return Array.from(tipo).length > MAXIMO_TIPO
    ? `el nombre del tipo pasa de ${MAXIMO_TIPO} caracteres.`
    : null;
}

const errorDePiso = (piso: string): string =>
  Array.from(piso).length > 40
    ? 'el nombre del piso pasa de 40 caracteres.'
    : `${cita(piso)} no sirve como nombre de piso. Usa letras o números.`;

/** Lee las filas en orden: recuerda los números y los pisos nuevos que ya aparecieron. */
export function crearLectorDeFilas({ habitaciones, tipos, pisos }: Inventario) {
  const existentes = new Set(habitaciones.map((h) => h.numero));
  const porNombre = new Map(tipos.map((t) => [clave(t.nombre), t.nombre]));
  const vistas = new Map<string, number>();
  const pisosNuevos = new Map<string, string>();

  const leerSuNumero = (escrita: FilaEscrita) => {
    const numero = escrita.numero.esFecha ? null : leerNumero(limpiar(escrita.numero.texto));
    if (numero === null) return { numero, error: errorDeNumero(escrita) };
    const antes = vistas.get(numero);
    if (antes === undefined) vistas.set(numero, escrita.fila);
    const error =
      antes === undefined ? null : `la ${numero} está repetida; también está en la fila ${antes}.`;
    return { numero, error };
  };

  /** Dos filas con «piso 3» y «Piso 3» son un solo piso nuevo, con el primer nombre que apareció. */
  const leerSuPiso = (texto: string): { nombre: string | null; error: string | null } => {
    const escrito = limpiar(texto);
    if (escrito === '') return { nombre: null, error: null };
    const piso = resolverPiso(escrito, pisos);
    if (!piso) return { nombre: null, error: errorDePiso(escrito) };
    if (!piso.nuevo) return { nombre: piso.nombre, error: null };
    const nombre = pisosNuevos.get(clave(piso.nombre)) ?? piso.nombre;
    pisosNuevos.set(clave(nombre), nombre);
    return { nombre, error: null };
  };

  const leer = (escrita: FilaEscrita): FilaLeida => {
    const { fila } = escrita;
    const { numero, error } = leerSuNumero(escrita);
    const tipoEscrito = limpiar(escrita.tipo);
    if (error === null && numero !== null && existentes.has(numero)) {
      return { fila, numero, tipo: '', piso: null, existe: true, tipoFaltante: null, errores: [] };
    }
    const tipo = porNombre.get(clave(tipoEscrito));
    const piso = leerSuPiso(escrita.piso);
    const errorTipo = errorDeTipo(tipoEscrito);
    const errores = [error, errorTipo, piso.error];
    return {
      fila,
      numero,
      tipo: tipo ?? tipoEscrito,
      piso: piso.nombre,
      existe: false,
      tipoFaltante: tipo === undefined && errorTipo === null ? tipoEscrito : null,
      errores: errores.filter((e) => e !== null),
    };
  };
  return { leer, pisosNuevos };
}
