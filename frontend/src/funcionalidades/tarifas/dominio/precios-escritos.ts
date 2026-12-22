import { Dinero, exito, fallo, type Resultado } from '@gesthor/dominio';

import {
  campoPrecio,
  type Campos,
  type CambioPrecio,
  type PrecioDeTipo,
  type PreciosEscritos,
} from './tarifas';

/** Los mismos límites que aplica la API. */
const MINIMO = Dinero.dePesos(1_000n);
const MAXIMO = Dinero.dePesos(100_000_000n);

type Leido = { readonly precio: Dinero | null } | { readonly error: string };

function leer(cifras: string): Leido {
  if (cifras === '') return { precio: null };
  const precio = Dinero.dePesos(BigInt(cifras));
  if (precio.esMenorQue(MINIMO)) {
    return { error: 'Escribe el precio completo, con los miles: $ 120.000, no 120.' };
  }
  if (precio.esMayorQue(MAXIMO)) return { error: 'El precio por noche va hasta $ 100.000.000.' };
  return { precio };
}

const igual = (uno: Dinero | null, otro: Dinero | null): boolean =>
  uno && otro ? uno.esIgualA(otro) : uno === otro;

/**
 * Compara lo escrito con lo guardado: qué queda y qué cambió. `alVaciar` es el error de borrar un precio que ya
 * había, donde no se puede quitar.
 */
export function leerPreciosEscritos(
  previos: readonly PrecioDeTipo[],
  escritos: PreciosEscritos,
  alVaciar?: string,
): Resultado<{ quedan: readonly PrecioDeTipo[]; cambios: readonly CambioPrecio[] }, Campos> {
  const errores: Record<string, string> = {};
  const cambios: CambioPrecio[] = [];
  const quedan: PrecioDeTipo[] = [];
  for (const [tipoId, cifras] of Object.entries(escritos)) {
    const previo = previos.find((p) => p.tipoId === tipoId)?.precio ?? null;
    const leido = leer(cifras);
    if ('error' in leido) errores[campoPrecio(tipoId)] = leido.error;
    else if (alVaciar && previo && !leido.precio) errores[campoPrecio(tipoId)] = alVaciar;
    else {
      if (leido.precio) quedan.push({ tipoId, precio: leido.precio });
      if (!igual(previo, leido.precio)) cambios.push({ tipoId, precio: leido.precio });
    }
  }
  return Object.keys(errores).length > 0 ? fallo(errores) : exito({ quedan, cambios });
}
