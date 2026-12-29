import { exito, fallo, type Resultado } from '@gesthor/dominio';
import { primeraLibre } from '../dominio/disponibilidad';
import { errorDisponibilidad } from '../dominio/errores-disponibilidad';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { DatosReserva, Reserva } from '../dominio/reserva';
import type { Venta } from './precio-de-venta';
import { type CambiosReservas, numeroDe } from './puertos/reservas';
import { reservaCreada } from './reserva-creada';

interface CualSeVende {
  readonly reservaId: string;
  /** null: la primera libre del tipo. */
  readonly habitacionId: string | null;
}

/** Con el turno tomado y el precio ya comprobado: reserva, noches, política y evento de una habitación (#80, #103). */
export async function venderHabitacion(
  cambios: CambiosReservas,
  { reservaId, habitacionId: elegida }: CualSeVende,
  datos: DatosReserva,
  { precios, plan, hoy }: Venta,
  ocurridoEn: Date,
): Promise<Resultado<Reserva, ErrorReserva>> {
  const [precio] = precios;
  if (!precio) throw new Error('No llegó el precio pedido');
  const { noches, total } = precio;
  if (!(await cambios.retenerSede())) return fallo(errorReserva('reserva.sede_inactiva'));
  const activas = await cambios.retenerActivas(datos.tipoId);
  const ocupadas = await cambios.ocupadas(datos, hoy);
  const candidatas = elegida === null ? activas : activas.filter((id) => id === elegida);
  const habitacionId = primeraLibre(candidatas, ocupadas, await cambios.fueraDeServicio());
  if (!habitacionId) {
    return fallo(
      elegida === null
        ? errorDisponibilidad('disponibilidad.agotada')
        : errorReserva('reserva.habitacion_ocupada'),
    );
  }
  const noReembolsableDesde = plan?.noReembolsable ? hoy : null;
  const nueva = { ...datos, reservaId, habitacionId, noches, noReembolsableDesde };
  const creadas = await cambios.crear([nueva], null);
  const numero = numeroDe(creadas.numeros, reservaId);
  await cambios.registrar(reservaCreada(nueva, creadas, ocurridoEn));
  return exito({
    ...{ ...datos, reservaId, numero, total },
    noReembolsable: plan?.noReembolsable ?? false,
    grupo: null,
    cancelacion: null,
    llegada: null,
    cierre: null,
  });
}
