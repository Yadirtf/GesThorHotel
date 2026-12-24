import { Dinero, type Fecha, sumarDias } from '@gesthor/dominio';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import { AnularMovimiento } from '../../../src/modulos/folios/aplicacion/anular-movimiento';
import { CargarConsumo } from '../../../src/modulos/folios/aplicacion/cargar-consumo';
import { ConsultarFolio } from '../../../src/modulos/folios/aplicacion/consultar-folio';
import type { RepositorioFolios } from '../../../src/modulos/folios/aplicacion/puertos/folios';
import { RegistrarDevolucion } from '../../../src/modulos/folios/aplicacion/registrar-devolucion';
import { RegistrarPago } from '../../../src/modulos/folios/aplicacion/registrar-pago';
import { RepartirCuenta } from '../../../src/modulos/folios/aplicacion/repartir-cuenta';
import { conReparto, SIN_DIVIDIR } from '../../../src/modulos/folios/dominio/reparto';
import type { Cuenta } from '../../../src/modulos/folios/dominio/folio';
import type { Movimiento } from '../../../src/modulos/folios/dominio/movimiento';
import { ANA, uuid } from '../reservas/reservas-en-memoria';

export const RESERVA = uuid(8001);
export const HOY = '2026-12-22' as Fecha;
export const pesos = (n: bigint) => Dinero.dePesos(n);

/** Tres noches de $ 180.000 desde `entrada`. */
export const cuentaDe = (entrada: Fecha = HOY, resto: Partial<Cuenta> = {}): Cuenta => ({
  ...{ reservaId: RESERVA, numero: 1001, entrada, salida: sumarDias(entrada, 3), huespedId: ANA },
  noches: [0, 1, 2].map((n) => ({ fecha: sumarDias(entrada, n), precio: pesos(180_000n) })),
  cancelacion: null,
  ...resto,
});

/** Una cuenta en memoria; a mediodía en Bogotá. */
export function foliosEnMemoria(cuenta = cuentaDe(), ahora = `${HOY}T17:00:00Z`) {
  const estado = { cuenta, ahora, repartos: SIN_DIVIDIR, conCaja: true };
  /** Los que entraron a la caja de quien pregunta. */
  const suyos = new Set<string>();
  const movimientos: Movimiento[] = [];
  const eventos: EventoDominio[] = [];
  const reloj = { ahora: () => new Date(estado.ahora) };
  const leer = (reservaId: string) =>
    Promise.resolve(
      estado.cuenta.reservaId === reservaId
        ? { cuenta: estado.cuenta, movimientos: [...movimientos], repartos: estado.repartos }
        : null,
    );
  const repositorio: RepositorioFolios = {
    leer: (_, reservaId) => leer(reservaId),
    cambiar: (_, trabajo) =>
      trabajo({
        retener: leer,
        movimiento: (id) => Promise.resolve(movimientos.find((m) => m.id === id) ?? null),
        tieneCaja: () => Promise.resolve(estado.conCaja),
        esDeSuCaja: (id) => Promise.resolve(suyos.has(id)),
        anotar: (nuevo) => {
          const anotado = { ...nuevo, registradoEn: reloj.ahora() };
          movimientos.push(anotado);
          return Promise.resolve(anotado);
        },
        repartir: (_reservaId, _version, cargos) =>
          Promise.resolve(void (estado.repartos = conReparto(estado.repartos, cargos))),
        registrar: (evento) => Promise.resolve(void eventos.push(evento)),
      }),
  };
  return {
    ...{ estado, movimientos, eventos, suyos },
    consultar: new ConsultarFolio(repositorio, reloj),
    cargar: new CargarConsumo(repositorio, reloj),
    repartir: new RepartirCuenta(repositorio, reloj),
    pagar: new RegistrarPago(repositorio, reloj),
    devolver: new RegistrarDevolucion(repositorio, reloj),
    anular: new AnularMovimiento(repositorio, reloj, () => uuid(9000 + movimientos.length)),
  };
}
