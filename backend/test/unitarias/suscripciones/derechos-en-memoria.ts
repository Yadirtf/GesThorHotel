import { randomUUID } from 'node:crypto';
import { CATALOGO_VIGENTE, type Catalogo } from '@gesthor/catalogo';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import type {
  EscritorDerechos,
  FuenteCatalogo,
} from '../../../src/modulos/suscripciones/aplicacion/puertos/escritor-derechos';
import type {
  LectorDerechos,
  MovimientoDeSede,
} from '../../../src/modulos/suscripciones/aplicacion/puertos/lector-derechos';
import type {
  Movimiento,
  MovimientoNuevo,
} from '../../../src/modulos/suscripciones/dominio/movimiento';

/**
 * El catálogo real con todos los módulos a la venta: hoy los que tienen dependencias (lavandería y POS necesitan
 * servicios) aún no se pueden contratar.
 */
export const CATALOGO_ABIERTO: Catalogo = {
  ...CATALOGO_VIGENTE,
  buscar: (codigo) => {
    const modulo = CATALOGO_VIGENTE.buscar(codigo);
    return modulo && { ...modulo, estado: 'disponible' };
  },
};

export const FUENTE: FuenteCatalogo = {
  vigenteEn: () => CATALOGO_ABIERTO,
  versiones: [CATALOGO_ABIERTO],
};

export const dia = (fecha: string): Date => new Date(`${fecha}T00:00:00Z`);

export const otorgar = (
  modulo: string,
  desde: string,
  venceEn: string | null,
  origen: Movimiento['origen'] = 'suscripcion',
): Movimiento => ({
  modulo,
  tipo: 'otorgar',
  origen,
  desde: dia(desde),
  venceEn: venceEn === null ? null : dia(venceEn),
  pagoRef: origen === 'suscripcion' ? `pago-${modulo}-${desde}` : null,
  solicitudId: origen === 'suscripcion' ? null : randomUUID(),
});

export const revocar = (
  modulo: string,
  en: string,
  origen: Movimiento['origen'] = 'suscripcion',
): Movimiento => ({
  modulo,
  tipo: 'revocar',
  origen,
  desde: dia(en),
  venceEn: null,
  pagoRef: null,
  solicitudId: null,
});

/** Bitácora de derechos en memoria: la sede activa del contexto recibe los movimientos. */
export function derechosEnMemoria(ahora: () => Date, iniciales: readonly MovimientoDeSede[] = []) {
  const movimientos: (MovimientoDeSede & Partial<MovimientoNuevo>)[] = [...iniciales];
  const eventos: EventoDominio[] = [];
  let lecturas = 0;
  const repositorio: LectorDerechos & EscritorDerechos = {
    leer: (contexto, modulos) => {
      lecturas += 1;
      return Promise.resolve(
        movimientos.filter(
          (m) => contexto.sedesPermitidas.includes(m.sedeId) && modulos.includes(m.modulo),
        ),
      );
    },
    cambiar: (contexto, trabajo) =>
      trabajo({
        ahora: ahora(),
        movimientos: movimientos.filter((m) => m.sedeId === contexto.sedeActivaId),
        agregar: (nuevos) => {
          movimientos.push(...nuevos.map((n) => ({ ...n, sedeId: contexto.sedeActivaId })));
          return Promise.resolve();
        },
        registrar: (nuevos) => {
          eventos.push(...nuevos);
          return Promise.resolve();
        },
      }),
  };
  return { repositorio, movimientos, eventos, lecturas: () => lecturas };
}
