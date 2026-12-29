import { fallo, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ChoqueDeBase } from '../../../compartido/infraestructura/base-datos/choques';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import type { SedeVendible } from '../../empresas';
import type { HabitacionesVendibles } from '../../habitaciones';
import type { EscrituraDeLlegada } from '../aplicacion/puertos/llegadas';
import type { CambiosReservas } from '../aplicacion/puertos/reservas';
import type { RepositorioSinReserva } from '../aplicacion/puertos/sin-reserva';
import type { ErrorReserva } from '../dominio/errores-reserva';
import { type ChoqueAlVender, ERRORES_AL_VENDER } from './crear-reservas-pg';
import { errorAlLlegar, llegadasEn } from './repositorio-llegadas-pg';
import { ventasEn } from './repositorio-reservas-pg';
import { turnoDeReservas } from './turno-de-reservas';

/** Sale de la transacción para que la base la deshaga: un `fallo` devuelto se confirmaría. */
class NoSeRecibio extends Error {
  constructor(readonly motivo: ErrorReserva) {
    super(motivo.codigo);
  }
}

/** La venta y el check-in de quien llega sin reserva, todo o nada (#103). */
export class RepositorioSinReservaPg implements RepositorioSinReserva {
  private readonly escrituras: EscriturasPorSede;

  constructor(
    ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
    private readonly sede: SedeVendible,
  ) {
    this.escrituras = turnoDeReservas(ejecutor);
  }

  async recibir<T>(
    contexto: ContextoEmpresa,
    trabajo: (
      ventas: CambiosReservas,
      llegadas: EscrituraDeLlegada,
    ) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>> {
    try {
      return await this.escrituras.ejecutar(contexto, async (tx) => {
        const hecho = await trabajo(
          ventasEn(tx, this.habitaciones, this.sede),
          llegadasEn(tx, this.habitaciones),
        );
        if (!hecho.ok) throw new NoSeRecibio(hecho.error);
        return hecho;
      });
    } catch (causa) {
      if (causa instanceof NoSeRecibio) return fallo(causa.motivo);
      const alLlegar = errorAlLlegar(causa);
      if (alLlegar) return fallo(alLlegar);
      if (causa instanceof ChoqueDeBase)
        return fallo(ERRORES_AL_VENDER[causa.codigo as ChoqueAlVender]);
      throw causa;
    }
  }
}
