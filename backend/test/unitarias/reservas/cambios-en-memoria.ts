import { Dinero, diasEntre, sumarDias } from '@gesthor/dominio';
import { CambiarEstadia } from '../../../src/modulos/reservas/aplicacion/cambiar-estadia';
import { PrecioDeLasNoches } from '../../../src/modulos/reservas/aplicacion/precio-del-cambio';
import type {
  LecturaDeCambio,
  RepositorioCambios,
} from '../../../src/modulos/reservas/aplicacion/puertos/cambio-de-estadia';
import type { NocheVendida, Reserva } from '../../../src/modulos/reservas/dominio/reserva';
import type { sedeEnMemoria } from './reservas-en-memoria';
import { TIPOS } from './reservas-en-memoria';

/** Todas las noches al mismo precio: así se venden en memoria, sin temporadas de por medio. */
function nochesDe({ entrada, salida, total }: Reserva): readonly NocheVendida[] {
  const cuantas = diasEntre(entrada, salida);
  const precio = Dinero.deCentavos(total.centavos / BigInt(cuantas));
  return Array.from({ length: cuantas }, (_, i) => ({ fecha: sumarDias(entrada, i), precio }));
}

/** Mover reservas en la sede en memoria (#85). */
export function cambiosEnMemoria(sede: ReturnType<typeof sedeEnMemoria>) {
  const versiones = new Map<string, number>();
  const indice = (id: string) => sede.reservas.findIndex((r) => r.reservaId === id);
  const lectura: LecturaDeCambio = {
    paraCambiar: (id) => {
      const [reserva, ocupacion] = [sede.reservas[indice(id)], sede.ocupaciones[indice(id)]];
      if (!reserva || !ocupacion) return Promise.resolve(null);
      return Promise.resolve({
        ...{ reserva, politica: 1, condiciones: { ...sede.condiciones } },
        lugar: { ...ocupacion },
        habitacionDesde: null,
        noches: nochesDe(reserva),
        version: versiones.get(id) ?? 1,
      });
    },
    destino: (id) => {
      const tipo = TIPOS.find((t) => t.habitaciones.includes(id));
      return Promise.resolve(
        tipo
          ? {
              ...{ numero: id.slice(-3), tipoId: tipo.tipoId, capacidad: tipo.capacidad },
              fueraDeServicio: sede.cerradas.includes(id),
            }
          : null,
      );
    },
    ocupadaPorOtra: (reservaId, { habitacionId, entrada, salida }) =>
      Promise.resolve(
        sede.ocupaciones.some(
          (o, i) =>
            i !== indice(reservaId) &&
            o.habitacionId === habitacionId &&
            o.salida > entrada &&
            o.entrada < salida,
        ),
      ),
  };
  const repositorio: RepositorioCambios = {
    leer: (_, trabajo) => trabajo(lectura),
    cambiar: (_, trabajo) =>
      trabajo({
        ...lectura,
        retenerSede: () => Promise.resolve(sede.estado.sedeActiva),
        mover: ({ reservaId, lugar, version, agregadas, quitadas }) => {
          const i = indice(reservaId);
          const reserva = sede.reservas[i]!;
          const total = [
            ...nochesDe(reserva).filter(({ fecha }) => !quitadas.includes(fecha)),
            ...agregadas,
          ].reduce((t, { precio }) => t.sumar(precio), Dinero.cero());
          const { entrada, salida } = lugar;
          sede.reservas[i] = { ...reserva, entrada, salida, total };
          sede.ocupaciones[i] = lugar;
          versiones.set(reservaId, version + 1);
          return Promise.resolve();
        },
        registrar: (evento) => Promise.resolve(void sede.eventos.push(evento)),
      }),
  };
  const reloj = { ahora: () => new Date(sede.estado.ahora) };
  return new CambiarEstadia(repositorio, new PrecioDeLasNoches(sede.precios), sede.nombrar, reloj);
}
