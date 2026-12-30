import { fechaEn, horaEn, sumarDias } from '@gesthor/dominio';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import type { EjecutorEmpresa } from '../../src/compartido/infraestructura/base-datos/ejecutor-empresa';
import { CerrarDia } from '../../src/modulos/cierre-dia/aplicacion/cerrar-dia';
import { ConsultarCierre } from '../../src/modulos/cierre-dia/aplicacion/consultar-cierre';
import { RepositorioCierresPg } from '../../src/modulos/cierre-dia/infraestructura/repositorio-cierres-pg';
import { cuentasParaElCierrePg } from '../../src/modulos/folios/infraestructura/cuentas-para-el-cierre-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { ConsultarReservas } from '../../src/modulos/reservas/aplicacion/consultar-reservas';
import { pendientesDelDiaPg } from '../../src/modulos/reservas/infraestructura/pendientes-del-dia-pg';

import { codigo, s } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { hotel, insertar, nombrar, otroEjecutor, reservas } from './apoyo-reservas';

/** El cierre del día sobre la base real (#109). La base mira su reloj: aquí no se finge la hora. */
export const relojDeVerdad = { ahora: () => new Date() };
const ZONA = 'America/Bogota';
const ahora = new Date();
/** La noche que está corriendo, contada en días: 0 es esa; −1, la última que terminó. */
const NOCHE = sumarDias(fechaEn(ahora, ZONA), horaEn(ahora, ZONA) < '05:00' ? -1 : 0);
export const noche = (n: number) => sumarDias(NOCHE, n);

const repositorio = (ejecutor: EjecutorEmpresa = otroEjecutor()) =>
  new RepositorioCierresPg(
    ejecutor,
    pendientesDelDiaPg,
    cuentasParaElCierrePg,
    habitacionesVendiblesPg,
  );
/** Con sus propios turnos, como otro proceso de la API. */
export const cerrador = () => new CerrarDia(repositorio(), relojDeVerdad);
const deReservas = new ConsultarReservas(reservas(), nombrar, relojDeVerdad);
const consultar = new ConsultarCierre(
  repositorio(),
  { reservas: (c, ids) => deReservas.leer(c, ids), personas: () => Promise.resolve(new Map()) },
  relojDeVerdad,
);
export const ver = (en: Solicitante = hotel.centro) => consultar.ejecutar(en);

const uno = cerrador();
export const cerrar = async (
  desde: string,
  hasta: string = desde,
  noLlegaron: readonly {
    reservaId: string;
    penalidadVista: string;
    senalesVistas?: boolean;
  }[] = [],
  en: Solicitante = hotel.centro,
  quien = uno,
) =>
  codigo(
    await quien.ejecutar(en, {
      ...{ desde, hasta },
      noLlegaron: noLlegaron.map((m) => ({ senalesVistas: false, ...m })),
    }),
  );

export const cerrados = async (en: Solicitante = hotel.centro) =>
  (
    await filas<{ fecha: string }>(
      'SELECT fecha::text FROM cierres_dia WHERE sede_id = $1 ORDER BY fecha',
      [en.acceso.sedeActivaId],
    )
  ).map((f) => f.fecha);

export const cancelada = async (reservaId: string) =>
  (
    await filas<{ motivo: string; penalidad: string }>(
      'SELECT motivo, penalidad::text FROM cancelaciones WHERE reserva_id = $1',
      [reservaId],
    )
  )[0];

/** Una vendida hace días, que la API ya no dejaría vender: $ 100.000 por noche. */
export async function vendidaAntes(habitacionId: string, entrada: string, salida: string) {
  const { rows } = await insertar(habitacionId, entrada, salida);
  const { reservaId } = rows[0] as { reservaId: string };
  await s.admin.pool.query(
    `INSERT INTO noches_reserva (empresa_id, sede_id, reserva_id, fecha, precio)
     SELECT empresa_id, sede_id, reserva_id, d::date, 100000 FROM estadias, generate_series(entrada, salida - 1, '1 day') d
      WHERE reserva_id = $1 ON CONFLICT DO NOTHING`,
    [reservaId],
  );
  return reservaId;
}
/** Con cobro por no llegar: la política de esa venta lo exige con un día de aviso. */
export const conPlazo = (dias: number | null) =>
  s.admin.pool.query('UPDATE politicas_sede SET dias_cancelacion_gratis = $2 WHERE sede_id = $1', [
    hotel.centro.acceso.sedeActivaId,
    dias,
  ]);
