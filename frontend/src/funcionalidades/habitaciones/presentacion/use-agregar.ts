import { type Dispatch, type SetStateAction, useState } from 'react';

import type { Inventario, Lote } from '../dominio/inventario';
import { type ErroresRango, expandirRango, type LoteHecho, sugerirDesde } from '../dominio/numeros';

/** En la lista de pisos: crear uno, o ninguno (cabañas, casas). */
export const PISO_NUEVO = 'nuevo';
export const SIN_PISO = 'sin-piso';

export interface NumeroVista {
  readonly numero: string;
  readonly existe: boolean;
  readonly elegida: boolean;
}

const siguienteNombre = (nombres: readonly string[]): string => {
  const cifras = nombres.map((n) => Number(/(\d{1,3})$/.exec(n)?.[1] ?? 0));
  return `Piso ${Math.max(0, ...cifras) + 1}`;
};

function pisoInicial({ pisos, habitaciones }: Inventario, propuesto: LoteHecho | null): string {
  const suyo = pisos.find((p) => p.nombre === propuesto?.nombrePiso);
  if (suyo) return suyo.pisoId;
  if (propuesto || habitaciones.length === 0) return PISO_NUEVO;
  return pisos.length === 0 ? SIN_PISO : '';
}

/** Con qué número seguir en el lugar elegido. */
function sugeridoEn(inventario: Inventario, piso: string, nombrePiso: string): string {
  if (piso === '') return '';
  const usados = new Set(inventario.habitaciones.map((h) => h.numero));
  if (piso === PISO_NUEVO) return sugerirDesde(nombrePiso, [], usados);
  const pisoId = piso === SIN_PISO ? null : piso;
  const suyas = inventario.habitaciones.filter((h) => h.pisoId === pisoId).map((h) => h.numero);
  const nombre = inventario.pisos.find((p) => p.pisoId === pisoId)?.nombre ?? '';
  return sugerirDesde(nombre, suyas, usados);
}

function verNumeros(
  { habitaciones }: Inventario,
  rango: readonly string[],
  quitadas: readonly string[],
): readonly NumeroVista[] {
  const usados = new Set(habitaciones.map((h) => h.numero));
  return rango.map((numero) => {
    const existe = usados.has(numero);
    return { numero, existe, elegida: !existe && !quitadas.includes(numero) };
  });
}

function pisoDelLote(piso: string, idNuevo: string, nombre: string): Lote['piso'] {
  if (piso === SIN_PISO) return null;
  return piso === PISO_NUEVO ? { pisoId: idNuevo, nombre: nombre.trim() } : { pisoId: piso };
}

/** Los ids se fijan una vez por número: reintentar el mismo envío no crea otras habitaciones. */
function crearIds() {
  const porNumero = new Map<string, string>();
  return {
    piso: crypto.randomUUID(),
    de(numero: string): string {
      const id = porNumero.get(numero) ?? crypto.randomUUID();
      porNumero.set(numero, id);
      return id;
    },
  };
}

/** Lo llenado hasta ahora. En null, lo que nadie ha escrito: se sugiere. */
export interface Borrador {
  readonly tipoId: string;
  readonly piso: string;
  readonly nombrePiso: string | null;
  readonly desde: string | null;
  readonly hasta: string;
  readonly quitadas: readonly string[];
}

export const crearBorrador = (
  inventario: Inventario,
  tipoId: string,
  propuesto: LoteHecho | null,
): Borrador => ({
  tipoId,
  piso: pisoInicial(inventario, propuesto),
  nombrePiso: propuesto?.nombrePiso ?? null,
  desde: propuesto?.desde ?? null,
  hasta: propuesto?.hasta ?? '',
  quitadas: [],
});

/**
 * Lo que se llena al agregar habitaciones. Lo sugerido (nombre del piso, desde) se recalcula mientras nadie lo
 * escriba; lo escrito nunca se pisa. El borrador vive en la página: ir a crear un tipo no lo pierde.
 */
export function useAgregar(
  inventario: Inventario,
  borrador: Borrador,
  setBorrador: Dispatch<SetStateAction<Borrador>>,
) {
  const [ids] = useState(crearIds);
  const poner =
    (campo: 'tipoId' | 'piso' | 'nombrePiso' | 'desde' | 'hasta') => (texto: string) => {
      setBorrador((previo) => ({ ...previo, [campo]: texto }));
    };
  const { piso, hasta, quitadas } = borrador;
  // Un tipo que ya no está en la lista se vuelve a pedir.
  const tipoId = inventario.tipos.find((t) => t.tipoId === borrador.tipoId)?.tipoId ?? '';
  const nombrePiso = borrador.nombrePiso ?? siguienteNombre(inventario.pisos.map((p) => p.nombre));
  const desde = borrador.desde ?? sugeridoEn(inventario, piso, nombrePiso);
  const rango = expandirRango(desde, hasta);
  const numeros = verNumeros(inventario, rango.ok ? rango.valor : [], quitadas);
  const elegidas = numeros.filter((n) => n.elegida).map((n) => n.numero);
  const errorRango: ErroresRango = rango.ok ? {} : rango.error;
  const existente = inventario.pisos.find((p) => p.pisoId === piso);

  return {
    tipoId,
    piso,
    nombrePiso,
    desde,
    hasta,
    numeros,
    elegidas,
    errorRango,
    /** Cómo se nombra el lugar en la confirmación: «Piso 1», o vacío sin pisos. */
    lugar: existente?.nombre ?? (piso === PISO_NUEVO ? nombrePiso.trim() : ''),
    setTipoId: poner('tipoId'),
    setPiso: poner('piso'),
    setNombrePiso: poner('nombrePiso'),
    setDesde: poner('desde'),
    setHasta: poner('hasta'),
    alternar: (numero: string) => {
      setBorrador((previo) => ({
        ...previo,
        quitadas: previo.quitadas.includes(numero)
          ? previo.quitadas.filter((n) => n !== numero)
          : [...previo.quitadas, numero],
      }));
    },
    lote: (): Lote => ({
      tipoId,
      piso: pisoDelLote(piso, ids.piso, nombrePiso),
      habitaciones: elegidas.map((numero) => ({ habitacionId: ids.de(numero), numero })),
    }),
  };
}

export type AgregarVivo = ReturnType<typeof useAgregar>;
