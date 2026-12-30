import type { RastroVisita } from '../aplicacion/puertos/rastro-visita';

const CLAVE = 'gesthor.soporte';
const FORMA = /^([0-9a-f-]{36}) ([0-9a-f-]{36})(?: (\d{1,6}))?$/;

/** En sessionStorage: es de esta pestaña. Sin almacenamiento, el acceso se cierra solo a los 30 minutos. */
export const crearRastroVisitaLocal = (): RastroVisita => ({
  leer() {
    try {
      const [, accesoId, hotelId, desde] =
        FORMA.exec(globalThis.sessionStorage.getItem(CLAVE) ?? '') ?? [];
      return accesoId && hotelId
        ? { accesoId, hotelId, desde: desde ? Number(desde) : null }
        : null;
    } catch {
      return null;
    }
  },
  guardar(acceso) {
    try {
      if (acceso) {
        const { accesoId, hotelId, desde } = acceso;
        const partes = [accesoId, hotelId, ...(desde === null ? [] : [desde])];
        globalThis.sessionStorage.setItem(CLAVE, partes.join(' '));
      } else globalThis.sessionStorage.removeItem(CLAVE);
    } catch {
      // Sin almacenamiento no hay nada que recordar.
    }
  },
});
