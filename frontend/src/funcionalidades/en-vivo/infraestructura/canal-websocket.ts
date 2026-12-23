import type { CanalEnVivo } from '../aplicacion/puertos/canal-en-vivo';
import { ConexionSede, type DependenciasConexion } from './conexion-sede';

/** Pasar de una pantalla en vivo a otra no debe cerrar y abrir la conexión. */
const DESPEDIDA_MS = 1_000;

export function crearCanalWebSocket(dependencias: DependenciasConexion): CanalEnVivo {
  const conexiones = new Map<string, ConexionSede>();
  return {
    escuchar(sedeId, oyente) {
      const conexion = conexiones.get(sedeId) ?? new ConexionSede(sedeId, dependencias);
      conexiones.set(sedeId, conexion);
      conexion.sumar(oyente);
      return () => {
        conexion.quitar(oyente);
        setTimeout(() => {
          if (!conexion.sinOyentes || conexiones.get(sedeId) !== conexion) return;
          conexiones.delete(sedeId);
          conexion.cerrar();
        }, DESPEDIDA_MS);
      };
    },
  };
}

/** Sin en vivo las pantallas se releen solas cada tanto, como siempre. */
export const CANAL_APAGADO: CanalEnVivo = { escuchar: () => () => undefined };
