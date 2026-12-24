import { exito, fallo, fechaEn, type Resultado } from '@gesthor/dominio';
import {
  contextoDe,
  type Solicitante,
} from '../../../compartido/aplicacion/acceso/contexto-de-peticion';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ZONA_HOTEL } from '../../../compartido/dominio/zona-hotel';
import { leerPlazo, sigueVivo, sinConfirmar } from '../dominio/bloqueo';
import { type ErrorReserva, errorReserva } from '../dominio/errores-reserva';
import type { RepositorioBloqueos } from './puertos/bloqueos';
import type { NombresDeHuespedes } from './puertos/nombres';

/** Mover la fecha límite de lo apartado, o liberarlo antes (#93). Devuelven el grupo al que pertenece. */
export class CambiarApartadas {
  constructor(
    private readonly bloqueos: RepositorioBloqueos,
    private readonly huespedes: NombresDeHuespedes,
    private readonly reloj: Reloj,
  ) {}

  /** `hastaVista`: la fecha que tenía en pantalla, para no pisar el cambio de otra persona. */
  async cambiarPlazo(
    solicitante: Solicitante,
    bloqueoId: string,
    { hasta: escrita, hastaVista }: { readonly hasta: string; readonly hastaVista: string },
  ): Promise<Resultado<string, ErrorReserva>> {
    const contexto = contextoDe(solicitante);
    // Se lee antes del turno, para no pedir otra conexión con él tomado.
    const alargable =
      escrita <= hastaVista || (await this.responsableAutoriza(contexto, bloqueoId));
    return this.bloqueos.cambiar(contexto, async (cambios) => {
      const bloqueo = await cambios.leerBloqueo(bloqueoId);
      if (!bloqueo) return fallo(errorReserva('bloqueo.no_encontrado'));
      const { grupoId, hasta: anterior } = bloqueo;
      const ahora = this.reloj.ahora();
      const hoy = fechaEn(ahora, ZONA_HOTEL);
      if (!sigueVivo(bloqueo, hoy)) return fallo(errorReserva('bloqueo.ya_liberado'));
      const plazo = leerPlazo(escrita, bloqueo, hoy);
      if (!plazo.ok) return plazo;
      if (plazo.valor === anterior) return exito(grupoId);
      if (anterior !== hastaVista) return fallo(errorReserva('bloqueo.cambio_entretanto'));
      if (!alargable) return fallo(errorReserva('reserva.huesped_no_disponible'));
      await cambios.cambiar(bloqueoId, { hasta: plazo.valor, soltado: false });
      const numero = (await cambios.leer(grupoId))?.numero;
      await cambios.registrar([
        {
          tipo: 'reservas.apartadas-prorrogadas',
          ocurridoEn: ahora,
          carga: { bloqueoId, grupoId, numero, anterior, nueva: plazo.valor },
        },
      ]);
      return exito(grupoId);
    });
  }

  /** Alargarlo sigue usando los datos de quien responde: si los retiró, solo se acorta o se libera. */
  private async responsableAutoriza(
    contexto: ContextoEmpresa,
    bloqueoId: string,
  ): Promise<boolean> {
    const huespedId = await this.bloqueos.responsableDe(contexto, bloqueoId);
    if (huespedId === null) return true;
    return (await this.huespedes.leer(contexto, [huespedId])).get(huespedId)?.autoriza === true;
  }

  /** Repetirlo, o llegar cuando ya se venció, no es un error: ya están a la venta. */
  liberar(solicitante: Solicitante, bloqueoId: string): Promise<Resultado<string, ErrorReserva>> {
    return this.bloqueos.cambiar(contextoDe(solicitante), async (cambios) => {
      const bloqueo = await cambios.leerBloqueo(bloqueoId);
      if (!bloqueo) return fallo(errorReserva('bloqueo.no_encontrado'));
      const { grupoId, hasta, habitaciones } = bloqueo;
      const ahora = this.reloj.ahora();
      if (!sigueVivo(bloqueo, fechaEn(ahora, ZONA_HOTEL))) return exito(grupoId);
      await cambios.cambiar(bloqueoId, { hasta, soltado: true });
      const numero = (await cambios.leer(grupoId))?.numero;
      await cambios.registrar([
        {
          tipo: 'reservas.apartadas-liberadas',
          ocurridoEn: ahora,
          carga: { bloqueoId, grupoId, numero, habitaciones: sinConfirmar(habitaciones).length },
        },
      ]);
      return exito(grupoId);
    });
  }
}
