import { randomUUID } from 'node:crypto';
import type { RepositorioPines } from '../../../src/modulos/identidad/aplicacion/puertos/pines';
import { CONTRASENA, CUENTA, EMPRESA, type RelojFalso } from './sesiones-en-memoria';

export const COOKIE = 'c'.repeat(43);
export const LUIS = 'aaaaaaaa-0000-4000-8000-0000000000cc';
export const PIN = '482915';
const POR_PERSONA = 5;
const POR_DISPOSITIVO = 20;

/** El repositorio de PIN con las reglas de la migración 0024: un dispositivo y una persona, Luis. */
export function pinesEnMemoria(reloj: RelojFalso) {
  const estado = {
    hash: `h:${PIN}` as string | null,
    hashContrasena: `h:${CONTRASENA}`,
    disponible: true,
    fallos: 0,
    fallosDispositivo: 0,
    bloqueado: false,
    abiertas: [] as { refresh: string; anterior: string | null }[],
  };
  const repositorio: RepositorioPines = {
    personas: (cookie) =>
      Promise.resolve(
        cookie === COOKIE
          ? {
              dispositivo: 'Recepción',
              sede: 'Centro',
              personas: estado.hash ? [{ miembroId: LUIS, nombre: 'Luis Rojas' }] : [],
            }
          : null,
      ),
    contarIntento: (cookie, miembroId) => {
      if (cookie !== COOKIE) return Promise.resolve({ estado: 'sin-dispositivo' });
      if (estado.fallosDispositivo >= POR_DISPOSITIVO) {
        const hasta = new Date(reloj.ahora().getTime() + 3_600_000);
        return Promise.resolve({ estado: 'dispositivo-bloqueado', hasta });
      }
      const esLuis = miembroId === LUIS && estado.hash !== null;
      if (esLuis && (estado.bloqueado || estado.fallos >= POR_PERSONA)) {
        return Promise.resolve({ estado: 'pide-contrasena' });
      }
      estado.fallosDispositivo += 1;
      if (esLuis) estado.fallos += 1;
      return Promise.resolve({ estado: 'admitido', hash: esLuis ? estado.hash : null });
    },
    registrarFallo: () => {
      estado.bloqueado ||= estado.fallos >= POR_PERSONA;
      return Promise.resolve(estado.bloqueado);
    },
    abrir: (e) => {
      if (e.hashPin !== estado.hash) return Promise.resolve(null);
      estado.fallos -= 1;
      estado.fallosDispositivo -= 1;
      estado.abiertas.push({ refresh: e.refresh, anterior: e.refreshAnterior });
      return Promise.resolve({ sesionId: randomUUID(), cuentaId: CUENTA, empresaId: EMPRESA });
    },
    mio: () =>
      Promise.resolve({
        activo: estado.hash !== null,
        disponible: estado.disponible,
        hashContrasena: estado.hashContrasena,
      }),
    guardar: (_ctx, hash, hashContrasena) => {
      if (hash !== null && hashContrasena !== estado.hashContrasena) return Promise.resolve(false);
      estado.hash = hash;
      return Promise.resolve(true);
    },
  };
  return { repositorio, estado };
}
