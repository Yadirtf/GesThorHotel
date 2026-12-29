import { exito, fallo, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import { nocheDe } from '../../../compartido/dominio/noche-de-hotel';
import { type CodigoPropio, type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import { impideLlegar, type Llegada, primeraNocheDe } from '../dominio/llegada';
import type { Reserva } from '../dominio/reserva';
import { listasDe } from './habitaciones-listas';
import { momento } from './momento';
import type { EscrituraDeLlegada, RepositorioLlegadas, ReservaQueLlega } from './puertos/llegadas';
import type { HuespedConocido, NombresDeHuespedes } from './puertos/nombres';
import type { NombrarReservas, VistaReserva } from './vista-reserva';

export interface PedidoDeLlegada {
  readonly reservaId: string;
  /** Lo genera la app: repetirlo no registra dos veces. */
  readonly llegadaId: string;
  /** null: no autorizó sus datos y se aloja igual. */
  readonly huespedId: string | null;
  /** La que se miraba al decidir. */
  readonly versionVista: number;
  /** Llegó el día en que entraba y no se anotó: no se mira cómo está la habitación. */
  readonly yaEstaba: boolean;
}

type Hecho = Resultado<Reserva, ErrorReserva>;
const no = (codigo: CodigoPropio) => fallo(errorReserva(codigo));

/** El check-in (#98, ADR-0031): quién llegó, a qué habitación y desde qué noche. */
export class RegistrarLlegada {
  constructor(
    private readonly llegadas: RepositorioLlegadas,
    private readonly huespedes: NombresDeHuespedes,
    private readonly nombrar: NombrarReservas,
    private readonly reloj: Reloj,
  ) {}

  /** `soloVigentes`: una cancelada o que ya terminó responde igual que si no existiera. */
  async ejecutar(
    solicitante: Solicitante,
    pedido: PedidoDeLlegada,
    soloVigentes = false,
  ): Promise<Resultado<VistaReserva, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    const { huespedId } = pedido;
    // Antes del turno: es de otro módulo y no hace esperar a las ventas.
    const conocido =
      huespedId === null
        ? undefined
        : (await this.huespedes.leer(contexto, [huespedId])).get(huespedId);
    const hecha = await this.llegadas.cambiar<Reserva, ErrorReserva>(contexto, async (c) => {
      const que = await c.deReserva(pedido.reservaId);
      const instante = this.reloj.ahora();
      const terminada = que && que.reserva.salida < momento(instante).fecha;
      if (!que || (soloVigentes && (terminada || que.reserva.cancelacion))) {
        return no('reserva.no_encontrada');
      }
      if (que.reserva.cancelacion) return no('reserva.ya_cancelada');
      return que.reserva.llegada
        ? yaLlego(c, que.reserva, que.reserva.llegada, pedido, { conocido, instante })
        : registrarLlegada(c, que, pedido, { conocido, instante });
    });
    if (!hecha.ok) return hecha;
    const [vista] = await this.nombrar.ejecutar(contexto, [hecha.valor]);
    if (!vista) throw new Error('La reserva que llegó no se pudo mostrar');
    return exito(vista);
  }
}

export interface Situacion {
  readonly conocido: HuespedConocido | undefined;
  readonly instante: Date;
}

/** Quien ya tenía la reserva se aloja aunque después retirara su permiso (ADR-0017 punto 6). */
const sePuedeUsar = (
  huespedId: string | null,
  reserva: Reserva,
  conocido: HuespedConocido | undefined,
): boolean =>
  huespedId === null ||
  conocido?.autoriza === true ||
  (conocido !== undefined && huespedId === reserva.huespedId);

/** Un reintento, o los datos de quien llegó sin darlos. */
async function yaLlego(
  cambios: EscrituraDeLlegada,
  reserva: Reserva,
  llegada: Llegada,
  { llegadaId, huespedId }: PedidoDeLlegada,
  { conocido, instante }: Situacion,
): Promise<Hecho> {
  if (llegada.llegadaId !== llegadaId) return no('llegada.ya_registrada');
  if (llegada.huespedId === huespedId) return exito(reserva);
  if (reserva.cierre) return no('reserva.ya_salio');
  if (llegada.huespedId !== null || huespedId === null) return no('llegada.id_en_uso');
  if (reserva.salida < momento(instante).fecha) return no('llegada.fuera_de_fechas');
  if (!sePuedeUsar(huespedId, reserva, conocido)) return no('reserva.huesped_no_disponible');
  await cambios.completarHuesped(llegadaId, huespedId);
  const { reservaId, numero } = reserva;
  await cambios.registrar({
    tipo: 'reservas.huesped-de-llegada-registrado',
    ocurridoEn: instante,
    carga: { reservaId, numero, huespedId },
  });
  return exito({ ...reserva, llegada: { ...llegada, huespedId } });
}

/** También para quien llega sin reserva (#103), en la misma transacción que la vende. */
export async function registrarLlegada(
  cambios: EscrituraDeLlegada,
  { reserva, habitacionId, version }: ReservaQueLlega,
  pedido: PedidoDeLlegada,
  { conocido, instante }: Situacion,
): Promise<Hecho> {
  const { llegadaId, huespedId } = pedido;
  const { reservaId, numero } = reserva;
  const deQuien = await cambios.reservaDe(llegadaId);
  if (deQuien) return no(deQuien === reservaId ? 'llegada.deshecha' : 'llegada.id_en_uso');
  const ahora = momento(instante);
  const impide = impideLlegar(reserva, ahora.fecha, pedido.yaEstaba);
  if (impide) return no(impide);
  if (version !== pedido.versionVista) return no('reserva.cambio_entretanto');
  if (!sePuedeUsar(huespedId, reserva, conocido)) return no('reserva.huesped_no_disponible');
  const habitacion = await cambios.retenerHabitacion(habitacionId);
  // La noche en que entra se mira siempre, también de madrugada: solo es un olvido desde la siguiente.
  const yaEstaba = pedido.yaEstaba && reserva.entrada < nocheDe(instante);
  if (!yaEstaba) {
    const listas = await listasDe(cambios, [habitacionId], reservaId, ahora.fecha);
    if (!habitacion || !listas.has(habitacionId)) return no('llegada.habitacion_no_lista');
  }
  const primeraNoche = primeraNocheDe(reserva, ahora, yaEstaba);
  const nueva = { llegadaId, huespedId, primeraNoche };
  const llegada = await cambios.registrarLlegada(reservaId, version, nueva);
  await cambios.registrar({
    tipo: 'reservas.llegada-registrada',
    ocurridoEn: instante,
    carga: {
      ...{ reservaId, numero, llegadaId, huespedId, primeraNoche, yaEstaba },
      habitacion: habitacion?.numero ?? null,
    },
  });
  return exito({ ...reserva, llegada });
}
