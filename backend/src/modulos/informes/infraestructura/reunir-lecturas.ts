import {
  type OpcionesSemaforo,
  Semaforo,
} from '../../../compartido/infraestructura/concurrencia/semaforo';
import type { LectorDiasCerrados } from '../../cierre-dia';
import type { HabitacionesActivas } from '../../habitaciones';
import type { LectorNochesVendidas } from '../../reservas';
import type { LecturasOcupacion } from '../aplicacion/puertos/lecturas-ocupacion';

/** Leer un año cuesta más que vender: pocos a la vez, para que siempre queden conexiones libres para recepción. */
const TURNOS: OpcionesSemaforo = { maximo: 2, enEspera: 60, esperaMs: 10_000 };

/** Cada dato lo lee su dueño, uno tras otro: un informe nunca ocupa más de una conexión. */
export function reunirLecturas(
  noches: LectorNochesVendidas,
  cierres: LectorDiasCerrados,
  habitaciones: HabitacionesActivas,
): LecturasOcupacion {
  const turnos = new Semaforo(TURNOS);
  const leer: LecturasOcupacion['leer'] = async (contexto, { desde, hasta }) => {
    const vendido = await noches.leer(contexto, desde, hasta);
    const cerrado = await cierres.leer(contexto, desde, hasta);
    return {
      vendidas: new Map(vendido.dias.map(({ fecha, ...dia }) => [fecha, dia])),
      primeraVendida: vendido.primera,
      cobrosPorCancelar: vendido.cobrosPorCancelar,
      cerrados: cerrado.habitaciones,
      primerCierre: cerrado.primero,
      activasHoy: await habitaciones.contar(contexto),
    };
  };
  return { leer: (contexto, periodo) => turnos.ejecutar(() => leer(contexto, periodo)) };
}
