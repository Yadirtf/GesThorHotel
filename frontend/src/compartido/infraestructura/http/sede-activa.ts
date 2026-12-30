/**
 * La sede en la que trabaja la persona (ADR-0013). La activa vive en memoria y el cliente HTTP la manda como
 * `x-gesthor-sede`; la última elegida en este equipo queda en localStorage por miembro (su id, no su correo),
 * para no preguntar cada mañana. Todo va atado al miembro: si otra persona entra en el mismo equipo, no hereda
 * la sede de quien salió. No es un secreto ni una autorización: la API comprueba en cada petición que entre a
 * esa sede. Solo la funcionalidad de acceso la escribe.
 */
export interface AlmacenSedeActiva {
  /** El almacén vigente en este instante, sin que lo cambie una visita de soporte que empiece o termine después. */
  readonly deAhora: () => AlmacenSedeActiva;
  /** La sede que viaja en cada petición, sea de quien sea. */
  readonly leer: () => string | null;
  /** La activa, solo si es de ese miembro. */
  readonly activaDe: (miembroId: string) => string | null;
  readonly guardada: (miembroId: string) => string | null;
  readonly fijar: (miembroId: string, sedeId: string | null) => void;
}

const PREFIJO = 'gesthor.sede.';
const FORMA_ID = /^[0-9a-f-]{36}$/i;

export function crearAlmacenSedeActiva(
  almacen: Storage | null = almacenDelNavegador(),
): AlmacenSedeActiva {
  let activa: { readonly miembroId: string; readonly sedeId: string | null } | null = null;
  const este: AlmacenSedeActiva = {
    deAhora: () => este,
    leer: () => activa?.sedeId ?? null,
    activaDe: (miembroId) => (activa?.miembroId === miembroId ? activa.sedeId : null),
    guardada(miembroId) {
      const valor = intentar(() => almacen?.getItem(PREFIJO + miembroId) ?? null);
      // Otro script del mismo origen podría escribir cualquier cosa: solo se acepta algo con forma de id.
      return valor !== null && valor !== undefined && FORMA_ID.test(valor) ? valor : null;
    },
    fijar(miembroId, sedeId) {
      activa = { miembroId, sedeId };
      intentar(() => {
        if (sedeId === null) almacen?.removeItem(PREFIJO + miembroId);
        else almacen?.setItem(PREFIJO + miembroId, sedeId);
      });
    },
  };
  return este;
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
