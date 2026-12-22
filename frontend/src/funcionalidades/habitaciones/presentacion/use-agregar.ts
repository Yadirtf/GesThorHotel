import { useState } from 'react';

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

/**
 * Lo que se llena al agregar habitaciones. Lo sugerido (nombre del piso, desde) se recalcula mientras nadie lo
 * escriba; lo escrito nunca se pisa.
 */
export function useAgregar(
  inventario: Inventario,
  tipoInicial: string,
  propuesto: LoteHecho | null,
) {
  const [tipoId, setTipoId] = useState(tipoInicial);
  const [piso, setPiso] = useState(() => pisoInicial(inventario, propuesto));
  const [nombreEscrito, setNombrePiso] = useState(propuesto?.nombrePiso ?? null);
  const [desdeEscrito, setDesde] = useState(propuesto?.desde ?? null);
  const [hasta, setHasta] = useState(propuesto?.hasta ?? '');
  const [quitadas, setQuitadas] = useState<readonly string[]>([]);
  const [ids] = useState(crearIds);

  const nombrePiso = nombreEscrito ?? siguienteNombre(inventario.pisos.map((p) => p.nombre));
  const desde = desdeEscrito ?? sugeridoEn(inventario, piso, nombrePiso);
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
    setTipoId,
    setPiso,
    setNombrePiso,
    setDesde,
    setHasta,
    alternar: (numero: string) => {
      setQuitadas((previas) =>
        previas.includes(numero) ? previas.filter((n) => n !== numero) : [...previas, numero],
      );
    },
    lote: (): Lote => ({
      tipoId,
      piso: pisoDelLote(piso, ids.piso, nombrePiso),
      habitaciones: elegidas.map((numero) => ({ habitacionId: ids.de(numero), numero })),
    }),
  };
}

export type AgregarVivo = ReturnType<typeof useAgregar>;
