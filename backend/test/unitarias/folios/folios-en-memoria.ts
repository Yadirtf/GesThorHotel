import { Dinero, type Fecha, sumarDias } from '@gesthor/dominio';
import type { EventoDominio } from '../../../src/compartido/dominio/evento-dominio';
import { AnularMovimiento } from '../../../src/modulos/folios/aplicacion/anular-movimiento';
import { CerrarEstadia } from '../../../src/modulos/folios/aplicacion/cerrar-estadia';
import { ReabrirEstadia } from '../../../src/modulos/folios/aplicacion/reabrir-estadia';
import { SalirAntes } from '../../../src/modulos/folios/aplicacion/salir-antes';
import { CargarConsumo } from '../../../src/modulos/folios/aplicacion/cargar-consumo';
import { ConsultarFolio } from '../../../src/modulos/folios/aplicacion/consultar-folio';
import type { RepositorioFolios } from '../../../src/modulos/folios/aplicacion/puertos/folios';
import { RegistrarDevolucion } from '../../../src/modulos/folios/aplicacion/registrar-devolucion';
import { RegistrarPago } from '../../../src/modulos/folios/aplicacion/registrar-pago';
import { DeshacerTraslado } from '../../../src/modulos/folios/aplicacion/deshacer-traslado';
import { TrasladarSaldo } from '../../../src/modulos/folios/aplicacion/trasladar-saldo';
import { RepartirCuenta } from '../../../src/modulos/folios/aplicacion/repartir-cuenta';
import { conReparto, SIN_DIVIDIR } from '../../../src/modulos/folios/dominio/reparto';
import type { Cuenta } from '../../../src/modulos/folios/dominio/folio';
import type { Movimiento } from '../../../src/modulos/folios/dominio/movimiento';
import {
  type CreditoDisponible,
  trasladadoDe,
  type Traslado,
} from '../../../src/modulos/folios/dominio/traslado';
import { ANA, uuid } from '../reservas/reservas-en-memoria';

export const RESERVA = uuid(8001);
export const HOY = '2026-12-22' as Fecha;
const HABITACION = { habitacionId: uuid(8101), numero: '204', anterior: 'limpia' };
export const pesos = (n: bigint) => Dinero.dePesos(n);

/** Tres noches de $ 180.000 desde `entrada`. */
export const cuentaDe = (entrada: Fecha = HOY, resto: Partial<Cuenta> = {}): Cuenta => ({
  ...{ reservaId: RESERVA, numero: 1001, entrada, salida: sumarDias(entrada, 3), huespedId: ANA },
  ...{ companiaId: null, firmeDesde: null },
  noches: [0, 1, 2].map((n) => ({ fecha: sumarDias(entrada, n), precio: pesos(180_000n) })),
  ...{ cancelacion: null, primeraNoche: null, version: 2, cierre: null },
  ...resto,
});

/** Una cuenta en memoria; a mediodía en Bogotá. */
export function foliosEnMemoria(cuenta = cuentaDe(), ahora = `${HOY}T17:00:00Z`) {
  const cero = { pagado: pesos(0n), retenido: pesos(0n) };
  const estado = { cuenta, ahora, repartos: SIN_DIVIDIR, conCaja: true, ocupada: false, ...cero };
  /** De qué reserva es cada check-out, también los deshechos. */
  const salidas = new Map<string, string>();
  const traslados: Traslado[] = [];
  /** Las empresas del hotel; lo que deben lo suma `retenerCredito`. */
  const empresas = new Map<string, CreditoDisponible>();
  /** Los que entraron a la caja de quien pregunta. */
  const suyos = new Set<string>();
  const movimientos: Movimiento[] = [];
  const eventos: EventoDominio[] = [];
  const reloj = { ahora: () => new Date(estado.ahora) };
  /** Como en la base: nada se anota en el mismo instante que otra cosa. */
  let anotados = 0;
  const alAnotar = () => new Date(reloj.ahora().getTime() + (anotados += 1));
  const leer = (reservaId: string) =>
    Promise.resolve(
      estado.cuenta.reservaId === reservaId
        ? {
            cuenta: estado.cuenta,
            movimientos: [...movimientos],
            repartos: estado.repartos,
            traslados: [...traslados],
            integracion: 'pendiente' as const,
          }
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
          const anotado = { ...nuevo, registradoEn: alAnotar() };
          movimientos.push(anotado);
          return Promise.resolve(anotado);
        },
        repartir: (_reservaId, _version, cargos) =>
          Promise.resolve(void (estado.repartos = conReparto(estado.repartos, cargos))),
        traslado: (id) => Promise.resolve(traslados.find((t) => t.id === id) ?? null),
        retenerCredito: (id) => {
          const empresa = empresas.get(id);
          const suyos = traslados.filter((t) => t.companiaId === id);
          return Promise.resolve(
            empresa
              ? { ...empresa, deuda: suyos.reduce((d, t) => d.sumar(t.monto), empresa.deuda) }
              : null,
          );
        },
        posicionEnSede: (id) => {
          const pasado = trasladadoDe(traslados.filter((t) => t.companiaId === id));
          const { pagado, retenido } = estado;
          return Promise.resolve({ debe: pasado.restar(pagado), pasado, retenido });
        },
        trasladar: (nuevo) => {
          const hecho = { ...nuevo, registradoEn: alAnotar() };
          traslados.push(hecho);
          return Promise.resolve(hecho);
        },
        reservaDeSalida: (id) => Promise.resolve(salidas.get(id) ?? null),
        cerrar: (reservaId, salidaId) => {
          salidas.set(salidaId, reservaId);
          const cierre = { salidaId, registradaEn: reloj.ahora() };
          estado.cuenta = { ...estado.cuenta, version: estado.cuenta.version + 1, cierre };
          return Promise.resolve({ ...HABITACION, cierre });
        },
        acortar: (_reservaId, salida) => {
          const noches = estado.cuenta.noches.filter(({ fecha }) => fecha < salida);
          return Promise.resolve(
            void (estado.cuenta = {
              ...estado.cuenta,
              salida,
              noches,
              version: estado.cuenta.version + 1,
            }),
          );
        },
        reabrir: () => {
          if (estado.ocupada) return Promise.resolve(null);
          estado.cuenta = { ...estado.cuenta, version: estado.cuenta.version + 1, cierre: null };
          return Promise.resolve({ ...HABITACION, anterior: null });
        },
        registrar: (evento) => Promise.resolve(void eventos.push(evento)),
      }),
  };
  /** Los que dejan decir por cuál empresa vienen. */
  const loPermiten = new Set([ANA]);
  const permisos = {
    leer: (_: unknown, ids: readonly string[]) =>
      Promise.resolve(new Map(ids.map((id) => [id, { cubreCompania: loPermiten.has(id) }]))),
  };
  return {
    ...{ loPermiten },
    ...{ estado, movimientos, eventos, suyos, traslados, empresas, repositorio },
    trasladar: new TrasladarSaldo(repositorio, permisos, reloj),
    deshacer: new DeshacerTraslado(repositorio, reloj, () => uuid(9500 + traslados.length)),
    consultar: new ConsultarFolio(repositorio, reloj),
    cargar: new CargarConsumo(repositorio, reloj),
    repartir: new RepartirCuenta(repositorio, reloj),
    pagar: new RegistrarPago(repositorio, reloj),
    devolver: new RegistrarDevolucion(repositorio, reloj),
    cerrar: new CerrarEstadia(repositorio, reloj),
    reabrir: new ReabrirEstadia(repositorio, reloj),
    salirAntes: new SalirAntes(repositorio, reloj),
    anular: new AnularMovimiento(repositorio, reloj, () => uuid(9000 + movimientos.length)),
  };
}
