/**
 * La sede en la que trabaja la persona (ADR-0013). La activa vive en memoria y el cliente HTTP la manda como
 * `x-gesthor-sede`; la última elegida en este equipo queda en localStorage por empresa, para no preguntar
 * cada mañana. No es un secreto ni una autorización: la API comprueba en cada petición que entre a esa sede.
 * Solo la funcionalidad de acceso la escribe.
 */
export interface AlmacenSedeActiva {
  leer(): string | null;
  guardada(empresaId: string): string | null;
  fijar(empresaId: string, sedeId: string | null): void;
}

const PREFIJO = 'gesthor.sede.';
const FORMA_ID = /^[0-9a-f-]{36}$/i;

export function crearAlmacenSedeActiva(
  almacen: Storage | null = almacenDelNavegador(),
): AlmacenSedeActiva {
  let activa: string | null = null;
  return {
    leer: () => activa,
    guardada(empresaId) {
      const valor = intentar(() => almacen?.getItem(PREFIJO + empresaId) ?? null);
      // Otro script del mismo origen podría escribir cualquier cosa: solo se acepta algo con forma de id.
      return valor !== null && valor !== undefined && FORMA_ID.test(valor) ? valor : null;
    },
    fijar(empresaId, sedeId) {
      activa = sedeId;
      intentar(() => {
        if (sedeId === null) almacen?.removeItem(PREFIJO + empresaId);
        else almacen?.setItem(PREFIJO + empresaId, sedeId);
      });
    },
  };
}

/** En modo privado o con el almacenamiento lleno, localStorage lanza: la sede sigue en memoria. */
function intentar<T>(accion: () => T): T | undefined {
  try {
    return accion();
  } catch {
    return undefined;
  }
}

function almacenDelNavegador(): Storage | null {
  return intentar(() => globalThis.localStorage) ?? null;
}
