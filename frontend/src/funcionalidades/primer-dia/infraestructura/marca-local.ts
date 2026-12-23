import type { Marca, MarcaPrimerDia } from '../aplicacion/puertos/marca-primer-dia';

const PREFIJO = 'gesthor.primer-dia.';

/** En localStorage por persona y sede (sus ids, sin datos personales). Sin almacenamiento, vive en memoria. */
export function crearMarcaLocal(
  almacen: Storage | null = intentar(() => globalThis.localStorage) ?? null,
): MarcaPrimerDia {
  const enMemoria = new Map<string, Marca | null>();
  const llave = (miembroId: string | null, sedeId: string) =>
    `${PREFIJO}${miembroId ?? ''}.${sedeId}`;
  return {
    leer(miembroId, sedeId) {
      const clave = llave(miembroId, sedeId);
      const recordada = enMemoria.get(clave);
      if (recordada !== undefined || miembroId === null) return recordada ?? null;
      const valor = intentar(() => almacen?.getItem(clave));
      return valor === 'pausado' || valor === 'listo' ? valor : null;
    },
    fijar(miembroId, sedeId, marca) {
      const clave = llave(miembroId, sedeId);
      enMemoria.set(clave, marca);
      if (miembroId === null) return;
      intentar(() => {
        if (marca === null) almacen?.removeItem(clave);
        else almacen?.setItem(clave, marca);
      });
    },
  };
}

/** En modo privado o con el almacenamiento lleno, localStorage lanza. */
function intentar<T>(accion: () => T): T | undefined {
  try {
    return accion();
  } catch {
    return undefined;
  }
}
