import type { Fecha } from '@gesthor/dominio';
import { DeshacerLlegada } from '../../../src/modulos/reservas/aplicacion/deshacer-llegada';
import { HabitacionesParaHoy } from '../../../src/modulos/reservas/aplicacion/habitaciones-para-hoy';
import { PrepararLlegada } from '../../../src/modulos/reservas/aplicacion/preparar-llegada';
import type {
  LecturaDeLlegada,
  RepositorioLlegadas,
} from '../../../src/modulos/reservas/aplicacion/puertos/llegadas';
import type { RepositorioSinReserva } from '../../../src/modulos/reservas/aplicacion/puertos/sin-reserva';
import { RecibirSinReserva } from '../../../src/modulos/reservas/aplicacion/recibir-sin-reserva';
import { RegistrarLlegada } from '../../../src/modulos/reservas/aplicacion/registrar-llegada';
import type { MarcaDeLimpieza } from '../../../src/modulos/reservas/dominio/llegada';
import { sedeEnMemoria, TIPOS, uuid } from './reservas-en-memoria';

/** El check-in sobre la sede en memoria (#98). La 101 y la 102 son Doble; la 201, Suite. */
export function llegadasEnMemoria(ahora = '2026-12-22T20:00:00Z') {
  const sede = sedeEnMemoria(TIPOS, ahora);
  const marcas = new Map<string, MarcaDeLimpieza>(
    [101, 102, 201].map((n) => [
      uuid(n),
      { estado: 'limpia', marcadaEn: new Date('2026-12-22T15:00:00Z') },
    ]),
  );
  /** Cuándo salió alguien de cada habitación. */
  const salidas: { habitacionId: string; salida: string }[] = [];
  /** Dónde hay alguien sin check-out, y qué día sale. */
  const adentro = new Map<string, Fecha>();
  const versiones = new Map<string, number>();
  const usadas = new Map<string, string>();
  const inactivas = new Set<string>();
  const indice = (id: string) => sede.reservas.findIndex((r) => r.reservaId === id);
  const lectura: LecturaDeLlegada = {
    deReserva: (id) => {
      const [reserva, ocupacion] = [sede.reservas[indice(id)], sede.ocupaciones[indice(id)]];
      if (!reserva || !ocupacion) return Promise.resolve(null);
      const { habitacionId } = ocupacion;
      return Promise.resolve({ reserva, habitacionId, version: versiones.get(id) ?? 1 });
    },
    marcas: (ids) => Promise.resolve(new Map([...marcas].filter(([id]) => ids.includes(id)))),
    usadas: (habitaciones, _, hoy) =>
      Promise.resolve(
        new Set(
          habitaciones
            .filter(
              ({ habitacionId, desde }) =>
                (adentro.get(habitacionId) ?? hoy) > hoy ||
                salidas.some(
                  (s) =>
                    s.habitacionId === habitacionId && s.salida <= hoy && s.salida >= (desde ?? ''),
                ),
            )
            .map((h) => h.habitacionId),
        ),
      ),
  };
  const guardar = (id: string, llegada: (typeof sede.reservas)[number]['llegada']) => {
    sede.reservas[indice(id)] = { ...sede.reservas[indice(id)]!, llegada };
    versiones.set(id, (versiones.get(id) ?? 1) + 1);
  };
  const repositorio: RepositorioLlegadas = {
    leer: (_, trabajo) =>
      trabajo({
        ...lectura,
        plano: () =>
          Promise.resolve({
            pisos: [],
            tipos: TIPOS,
            habitaciones: TIPOS.flatMap(({ tipoId, habitaciones }) =>
              habitaciones.map((habitacionId) => ({
                ...{ habitacionId, numero: habitacionId.slice(-3), pisoId: null, tipoId },
                estado: inactivas.has(habitacionId)
                  ? null
                  : (marcas.get(habitacionId)?.estado ?? 'sucia'),
              })),
            ),
          }),
        ocupadas: (noches, hoy) => Promise.resolve(sede.ocupadas(noches, hoy)),
        adentro: (desde) =>
          Promise.resolve(new Map([...adentro].filter(([, salida]) => salida >= desde))),
      }),
    cambiar: (_, trabajo) =>
      trabajo({
        ...lectura,
        reservaDe: (id) => Promise.resolve(usadas.get(id) ?? null),
        retenerHabitacion: (id) =>
          Promise.resolve(inactivas.has(id) ? null : { numero: id.slice(-3) }),
        registrarLlegada: (id, _version, nueva) => {
          const llegada = { ...nueva, registradaEn: sede.reloj.ahora() };
          usadas.set(nueva.llegadaId, id);
          guardar(id, llegada);
          return Promise.resolve(llegada);
        },
        completarHuesped: (llegadaId, huespedId) => {
          const reserva = sede.reservas[indice(usadas.get(llegadaId)!)]!;
          sede.reservas[indice(reserva.reservaId)] = {
            ...reserva,
            llegada: { ...reserva.llegada!, huespedId },
          };
          return Promise.resolve();
        },
        deshacer: (id) => Promise.resolve(guardar(id, null)),
        ensuciar: (id) => {
          const anterior = marcas.get(id)?.estado;
          if (anterior !== 'limpia' && anterior !== 'inspeccionada') return Promise.resolve(null);
          marcas.set(id, { estado: 'sucia', marcadaEn: sede.reloj.ahora() });
          return Promise.resolve({ numero: id.slice(-3), anterior });
        },
        registrar: (evento) => Promise.resolve(void sede.eventos.push(evento)),
      }),
  };
  /** Vende sin pasar por la venta: también con entrada de ayer. */
  const vender = (n: number, entrada: string, salida: string, huespedId: string | null = null) => {
    const reservaId = uuid(7000 + sede.reservas.length);
    const { cancelacion, ...base } = PLANTILLA;
    sede.reservas.push({
      ...base,
      ...{ reservaId, huespedId, cancelacion, numero: 1001 + sede.reservas.length },
      ...{ entrada: entrada as Fecha, salida: salida as Fecha },
    });
    sede.ocupaciones.push({
      habitacionId: uuid(n),
      entrada: entrada as Fecha,
      salida: salida as Fecha,
    });
    return reservaId;
  };
  const PLANTILLA = {
    ...{ tipoId: uuid(1), personas: 2, planId: null, companiaId: null, grupo: null },
    ...{ total: sede.tarifas.base[0]!.precio, noReembolsable: false },
    ...{ cancelacion: null, llegada: null, cierre: null },
  };
  const { nombrar, reloj, huespedes, reservas, ocupaciones, eventos } = sede;
  const recepcion: RepositorioSinReserva = {
    recibir: async (contexto, trabajo) => {
      const antes = [reservas.length, ocupaciones.length, eventos.length] as const;
      const hecho = await sede.ventas.cambiar(contexto, (ventas) =>
        repositorio.cambiar(contexto, (llegadas) => trabajo(ventas, llegadas)),
      );
      // Como la base: si falla no queda nada.
      if (!hecho.ok)
        [reservas, ocupaciones, eventos].forEach((lista, i) => lista.splice(antes[i] ?? 0));
      return hecho;
    },
  };
  return {
    ...sede,
    ...{ marcas, salidas, adentro, inactivas, vender, versiones, llegadas: repositorio },
    preparar: new PrepararLlegada(repositorio, nombrar, reloj),
    paraHoy: new HabitacionesParaHoy(repositorio, reloj),
    recibir: new RecibirSinReserva(recepcion, sede.precioDeVenta, huespedes, nombrar, reloj),
    registrar: new RegistrarLlegada(repositorio, huespedes, nombrar, reloj),
    deshacer: new DeshacerLlegada(repositorio, nombrar, reloj),
  };
}
