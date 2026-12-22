import type { ErrorInventario } from '../dominio/inventario';
import type { AgregarVivo } from './use-agregar';

export interface ErroresAgregar {
  readonly tipo?: string;
  readonly piso?: string;
  readonly nombrePiso?: string;
  readonly desde?: string;
  readonly hasta?: string;
}

/** Lo que falta antes de ir a la API; todo de una vez. */
export function erroresLocales(vivo: AgregarVivo): ErroresAgregar {
  const { tipoId, piso, nombrePiso, numeros, elegidas, errorRango } = vivo;
  const sinNumeros =
    numeros.length > 0 && elegidas.length === 0
      ? numeros.every((n) => n.existe)
        ? 'Ya tienes todas esas habitaciones. Escribe otros números.'
        : 'Elige al menos una habitación de la lista.'
      : undefined;
  return {
    ...(tipoId === '' ? { tipo: 'Elige el tipo de habitación.' } : {}),
    ...(piso === '' ? { piso: 'Elige el piso.' } : {}),
    ...(piso === 'nuevo' && nombrePiso.trim() === ''
      ? { nombrePiso: 'Escribe el nombre del piso.' }
      : {}),
    ...errorRango,
    ...(sinNumeros ? { desde: sinNumeros } : {}),
  };
}

/** Al salir de «Desde» o «Hasta»: solo lo que ya se escribió mal, no lo que falta por escribir. */
export function erroresDeRango({ desde, hasta, errorRango }: AgregarVivo): ErroresAgregar {
  return {
    ...(desde.trim() && errorRango.desde ? { desde: errorRango.desde } : {}),
    ...(hasta.trim() && errorRango.hasta ? { hasta: errorRango.hasta } : {}),
  };
}

/** Los campos que marcó la API, en los del formulario. Las habitaciones del lote se nombran por su número. */
export function erroresDeApi(error: ErrorInventario, enviados: readonly string[]): ErroresAgregar {
  if (error.tipo !== 'datos') return {};
  const { campos } = error;
  const filas = Object.entries(campos).flatMap(([campo, mensaje]) => {
    const fila = /^habitaciones\.(\d+)\.numero$/.exec(campo)?.[1];
    const numero = fila === undefined ? undefined : enviados[Number(fila)];
    return numero === undefined ? [] : [{ numero, mensaje }];
  });
  const [primera] = filas;
  return {
    ...(campos.tipoId ? { tipo: campos.tipoId } : {}),
    ...(campos['piso.pisoId'] ? { piso: campos['piso.pisoId'] } : {}),
    ...(campos['piso.nombre'] ? { nombrePiso: campos['piso.nombre'] } : {}),
    ...(primera ? { desde: `${filas.map((f) => f.numero).join(', ')}: ${primera.mensaje}.` } : {}),
  };
}
