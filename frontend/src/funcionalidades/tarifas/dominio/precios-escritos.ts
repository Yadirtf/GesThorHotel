import { Dinero, exito, fallo, formatearDinero, type Resultado } from '@gesthor/dominio';

import { ajustarACapacidad, mismoPrecio, type PrecioNoche } from './precio-por-personas';
import {
  campoPrecio,
  type Campos,
  type CambioPrecio,
  type PrecioDeTipo,
  type PrecioEscrito,
  type PreciosEscritos,
} from './tarifas';

/** Los mismos límites que aplica la API. */
const MINIMO = Dinero.dePesos(1_000n);
const MAXIMO = Dinero.dePesos(100_000_000n);

const PRINCIPAL = {
  bajo: 'Escribe el precio completo, con los miles: $ 120.000, no 120.',
  alto: 'El precio por noche va hasta $ 100.000.000.',
};
const OTRO = {
  bajo: 'Escribe el valor completo, con los miles: $ 30.000, no 30.',
  alto: 'Este valor va hasta $ 100.000.000.',
};

type Monto = { readonly monto: Dinero | null; readonly error?: string };

function leerMonto(cifras: string, textos: typeof PRINCIPAL): Monto {
  if (cifras === '') return { monto: null };
  const monto = Dinero.dePesos(BigInt(cifras));
  if (monto.esMenorQue(MINIMO)) return { monto: null, error: textos.bajo };
  return monto.esMayorQue(MAXIMO) ? { monto: null, error: textos.alto } : { monto };
}

export const textoPersonas = (n: number): string => (n === 1 ? '1 persona' : `${n} personas`);

/** Cuántas personas cubre el precio principal mientras se escribe. */
export const cubreEscrito = ({ capacidad, incluidas }: PrecioEscrito): number =>
  capacidad > 2 ? incluidas : capacidad;

export interface NocheLeida {
  /** Lo que se entiende de lo escrito, aunque otro campo tenga error; null si falta el principal. */
  readonly noche: PrecioNoche | null;
  /** Por campo del tipo: '' es el principal. */
  readonly errores: Partial<Readonly<Record<'' | '.una' | '.adicional', string>>>;
}

const enPesos = (cifras: string): string => formatearDinero(Dinero.dePesos(BigInt(cifras)));

/**
 * Lo que falta decir de las personas. En una temporada, un valor que el normal sí cobra no se deja vacío: quien solo
 * sube el precio principal dejaría de cobrarlo sin darse cuenta.
 */
function faltantes(escrito: PrecioEscrito, pide: { una: boolean; adicional: boolean }) {
  const { precio, una, adicional, normal } = escrito;
  const vacia = pide.una && una === '';
  const vacio = pide.adicional && adicional === '';
  if (precio === '' || !(vacia || vacio)) return {};
  if (!normal.una && !normal.adicional) {
    const nada = (vacia || !pide.una) && (vacio || !pide.adicional);
    const falta = 'Escribe cuánto cambia, o desmarca «Cambia según las personas».';
    return nada ? { [pide.una ? 'una' : 'adicional']: falta } : {};
  }
  return {
    ...(vacia && normal.una
      ? {
          una: `Normalmente una sola paga ${enPesos(normal.una)}. Escribe cuánto en esta temporada, o ${enPesos(precio)} si paga lo mismo.`,
        }
      : {}),
    ...(vacio && normal.adicional
      ? {
          adicional: `Normalmente cobras ${enPesos(normal.adicional)}. Escribe cuánto en esta temporada, o 0 si no se cobra.`,
        }
      : {}),
  };
}

/** Lo escrito para un tipo. Lo que está oculto en pantalla no cuenta. */
export function leerEscrito(escrito: PrecioEscrito, alFaltar = ''): NocheLeida {
  const principal = leerMonto(escrito.precio, PRINCIPAL);
  const personas = cubreEscrito(escrito);
  const { segunPersonas, capacidad } = escrito;
  const pide = { una: segunPersonas && personas > 1, adicional: segunPersonas && capacidad > 2 };
  const una = leerMonto(pide.una ? escrito.una : '', OTRO);
  const adicional = leerMonto(
    pide.adicional && escrito.adicional !== '0' ? escrito.adicional : '',
    OTRO,
  );
  const hayOtros = [una, adicional].some((m) => m.monto ?? m.error);
  const falta =
    escrito.precio === '' && hayOtros
      ? `Escribe el precio para ${textoPersonas(personas)}${alFaltar}.`
      : undefined;
  const carisima =
    principal.monto && una.monto?.esMayorQue(principal.monto)
      ? `Una sola persona no puede pagar más que ${personas} (${formatearDinero(principal.monto)}).`
      : undefined;
  const faltan: { una?: string; adicional?: string } = faltantes(escrito, pide);
  const errores = {
    '': principal.error ?? falta,
    '.una': una.error ?? carisima ?? faltan.una,
    '.adicional': adicional.error ?? faltan.adicional,
  };
  return {
    noche: principal.monto && armarNoche(principal.monto, una.monto, adicional.monto, personas),
    errores: Object.fromEntries(Object.entries(errores).filter(([, error]) => error)),
  };
}

/** Una sola que paga lo mismo que las demás no es un precio aparte. */
function armarNoche(
  precio: Dinero,
  una: Dinero | null,
  adicional: Dinero | null,
  incluidas: number,
): PrecioNoche {
  const menor = una?.esMenorQue(precio) ? una : null;
  if (!menor && !adicional) return { precio, porPersonas: null };
  return {
    precio,
    porPersonas: { una: menor, adicional: adicional && { incluidas, precio: adicional } },
  };
}

const buscar = (precios: readonly PrecioDeTipo[], tipoId: string): PrecioDeTipo | null =>
  precios.find((p) => p.tipoId === tipoId) ?? null;

/**
 * Lo que se manda a la API. «Fijo» solo se dice si lo que regía cambiaba según las personas: si ya era fijo se calla, y
 * así una pantalla abierta hace rato no borra lo que otra persona acaba de configurar.
 */
function aCambio(tipoId: string, noche: PrecioNoche | null, regia: PrecioNoche | null) {
  if (!noche) return { tipoId, precio: null };
  const { precio, porPersonas } = noche;
  return porPersonas || regia?.porPersonas ? { tipoId, precio, porPersonas } : { tipoId, precio };
}

/**
 * Compara lo escrito con lo guardado: qué queda y qué cambió. `base` es lo que rige sin temporada; `alVaciar`, el
 * error de borrar un precio que ya había donde no se puede quitar; `alFaltar`, la otra salida si falta el principal.
 */
export function leerPreciosEscritos(
  previos: readonly PrecioDeTipo[],
  escritos: PreciosEscritos,
  {
    base = [],
    alVaciar,
    alFaltar,
  }: {
    readonly base?: readonly PrecioDeTipo[];
    readonly alVaciar?: string;
    readonly alFaltar?: string;
  } = {},
): Resultado<{ quedan: readonly CambioPrecio[]; cambios: readonly CambioPrecio[] }, Campos> {
  const errores: Record<string, string> = {};
  const cambios: CambioPrecio[] = [];
  const quedan: CambioPrecio[] = [];
  for (const [tipoId, escrito] of Object.entries(escritos)) {
    const previo = buscar(previos, tipoId);
    const { noche, errores: suyos } = leerEscrito(escrito, alFaltar);
    const vaciado = alVaciar && previo && escrito.precio === '' ? { '': alVaciar } : {};
    for (const [campo, error] of Object.entries({ ...suyos, ...vaciado })) {
      errores[`${campoPrecio(tipoId)}${campo}`] = error;
    }
    const cambio = aCambio(tipoId, noche, previo ?? buscar(base, tipoId));
    if (noche) quedan.push(cambio);
    if (!mismoPrecio(previo && ajustarACapacidad(previo, escrito.capacidad), noche)) {
      cambios.push(cambio);
    }
  }
  return Object.keys(errores).length > 0 ? fallo(errores) : exito({ quedan, cambios });
}
