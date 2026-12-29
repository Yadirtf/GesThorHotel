import { CambiarHabitacion } from '../../../src/modulos/reservas/aplicacion/cambiar-habitacion';
import { PrepararCambioHabitacion } from '../../../src/modulos/reservas/aplicacion/preparar-cambio-habitacion';
import type { RepositorioCambioHabitacion } from '../../../src/modulos/reservas/aplicacion/puertos/cambio-de-habitacion';
import { llegadasEnMemoria } from './llegadas-en-memoria';
import { TIPOS, uuid } from './reservas-en-memoria';

/** Cambiar de habitación con el huésped adentro, sobre la sede en memoria (#103). */
export function cambioHabitacionEnMemoria(ahora?: string) {
  const sede = llegadasEnMemoria(ahora);
  const { llegadas, ocupaciones, reservas, versiones, marcas, inactivas, nombrar, reloj } = sede;
  /** Las que se retuvieron juntas. */
  const retenidas: (readonly string[])[] = [];
  const repositorio: RepositorioCambioHabitacion = {
    cambiar: (contexto, trabajo) =>
      llegadas.cambiar(contexto, (c) =>
        trabajo({
          ...c,
          destino: (id) => {
            const tipo = TIPOS.find((t) => t.habitaciones.includes(id));
            if (!tipo || inactivas.has(id)) return Promise.resolve(null);
            const fueraDeServicio = marcas.get(id)?.estado === 'fuera-de-servicio';
            const { tipoId, capacidad } = tipo;
            return Promise.resolve({ numero: id.slice(-3), tipoId, capacidad, fueraDeServicio });
          },
          ocupadaPorOtra: (reservaId, { habitacionId, entrada, salida }) =>
            Promise.resolve(
              ocupaciones.some(
                (o, i) =>
                  reservas[i]?.reservaId !== reservaId &&
                  o.habitacionId === habitacionId &&
                  o.salida > entrada &&
                  o.entrada < salida,
              ),
            ),
          retener: (ids) => Promise.resolve(void retenidas.push(ids)),
          numero: (id) => Promise.resolve(id.slice(-3)),
          pasar: (reservaId, version, habitacionId) => {
            const i = reservas.findIndex((r) => r.reservaId === reservaId);
            ocupaciones[i] = { ...ocupaciones[i]!, habitacionId };
            versiones.set(reservaId, version + 1);
            return Promise.resolve();
          },
        }),
      ),
  };
  /** Con el check-in hecho en la 101. */
  const alojado = (entrada: string, salida: string) => {
    const reservaId = sede.vender(101, entrada, salida);
    const llegadaId = uuid(9100);
    const i = reservas.findIndex((r) => r.reservaId === reservaId);
    const primeraNoche = reservas[i]!.entrada;
    const llegada = { llegadaId, primeraNoche, huespedId: null, registradaEn: reloj.ahora() };
    reservas[i] = { ...reservas[i]!, llegada };
    return reservaId;
  };
  return {
    ...sede,
    ...{ retenidas, alojado },
    cambiarHabitacion: new CambiarHabitacion(repositorio, nombrar, reloj),
    prepararCambio: new PrepararCambioHabitacion(llegadas, nombrar, reloj),
  };
}
