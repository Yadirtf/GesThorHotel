import { fallo, type Resultado } from '@gesthor/dominio';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import { ChoqueDeBase } from '../../../compartido/infraestructura/base-datos/choques';
import { compartir } from '../../../compartido/infraestructura/base-datos/compartir-transaccion';
import type { EjecutorEmpresa } from '../../../compartido/infraestructura/base-datos/ejecutor-empresa';
import type { EscriturasPorSede } from '../../../compartido/infraestructura/base-datos/escrituras-por-sede';
import type { Transaccion } from '../../../compartido/infraestructura/base-datos/transaccion';
import { registrarEventos } from '../../../compartido/infraestructura/eventos/registrar-eventos';
import type { SedeVendible } from '../../empresas';
import type { HabitacionesVendibles } from '../../habitaciones';
import type {
  CambiosReservas,
  RepositorioReservas,
  ReservaConCondiciones,
  ReservaPasada,
} from '../aplicacion/puertos/reservas';
import type { ErrorReserva } from '../dominio/errores-reserva';
import type { Reserva } from '../dominio/reserva';
import { cancelar } from './cancelar-pg';
import { type ChoqueAlVender, crearReservas, ERRORES_AL_VENDER } from './crear-reservas-pg';
import { leerDeHuesped } from './historial-huesped-pg';
import {
  leerHabitacionDe,
  leerParaCancelar,
  leerPorNumero,
  leerReserva,
  leerUltimas,
  leerVarias,
} from './leer-reservas-pg';
import { sinOfrecer } from './repositorio-estadias-pg';
import { turnoDeReservas } from './turno-de-reservas';

/** Reservas de la sede en PostgreSQL, con gesthor_app y RLS (ADR-0005, ADR-0017). */
export class RepositorioReservasPg implements RepositorioReservas {
  private readonly escrituras: EscriturasPorSede;

  constructor(
    private readonly ejecutor: EjecutorEmpresa,
    private readonly habitaciones: HabitacionesVendibles,
    private readonly sede: SedeVendible,
  ) {
    this.escrituras = turnoDeReservas(ejecutor);
  }

  ultimas(
    contexto: ContextoEmpresa,
    antesDe: number | null,
    maximo: number,
  ): Promise<readonly Reserva[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerUltimas(tx, antesDe, maximo),
    );
  }

  porNumero(contexto: ContextoEmpresa, numero: number): Promise<Reserva | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerPorNumero(tx, numero),
    );
  }

  porId(contexto: ContextoEmpresa, reservaId: string): Promise<Reserva | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerReserva(tx, reservaId),
    );
  }

  varias(contexto: ContextoEmpresa, reservaIds: readonly string[]): Promise<readonly Reserva[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerVarias(tx, reservaIds),
    );
  }

  deHuesped(
    contexto: ContextoEmpresa,
    huespedId: string,
    maximo: number,
  ): Promise<readonly ReservaPasada[]> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerDeHuesped(tx, huespedId, maximo),
    );
  }

  paraCancelar(
    contexto: ContextoEmpresa,
    reservaId: string,
  ): Promise<ReservaConCondiciones | null> {
    return this.ejecutor.ejecutar({ ...contexto, soloLectura: true }, (tx) =>
      leerParaCancelar(tx, reservaId),
    );
  }

  async cambiar<T>(
    contexto: ContextoEmpresa,
    trabajo: (cambios: CambiosReservas) => Promise<Resultado<T, ErrorReserva>>,
  ): Promise<Resultado<T, ErrorReserva>> {
    try {
      return await this.escrituras.ejecutar(contexto, (tx) =>
        trabajo(ventasEn(tx, this.habitaciones, this.sede)),
      );
    } catch (causa) {
      if (causa instanceof ChoqueDeBase)
        return fallo(ERRORES_AL_VENDER[causa.codigo as ChoqueAlVender]);
      throw causa;
    }
  }
}

/** Lo que se puede hacer con el turno de reservas tomado. */
export function ventasEn(
  tx: Transaccion,
  habitaciones: HabitacionesVendibles,
  sede: SedeVendible,
): CambiosReservas {
  return {
    leer: (reservaId) => leerReserva(tx, reservaId),
    habitacionDe: (reservaId) => leerHabitacionDe(tx, reservaId),
    paraCancelar: (reservaId) => leerParaCancelar(tx, reservaId),
    cancelar: (reservaId, cancelacion) => cancelar(tx, [{ ...cancelacion, reservaId }]),
    retenerSede: () => sede.retenerActiva(compartir(tx)),
    retenerActivas: async (tipoId) =>
      (await habitaciones.retenerActivas(compartir(tx), [tipoId])).get(tipoId) ?? [],
    ocupadas: (noches, hoy) => sinOfrecer(tx, habitaciones, noches, hoy),
    fueraDeServicio: async () => new Set(await habitaciones.fueraDeServicio(compartir(tx))),
    crear: (reservas, grupoId) => crearReservas(tx, reservas, grupoId),
    registrar: (evento) => registrarEventos(tx, [evento]),
  };
}
