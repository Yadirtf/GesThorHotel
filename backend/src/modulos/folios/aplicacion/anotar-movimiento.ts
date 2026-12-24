import { exito, fallo, type Fecha, type Resultado } from '@gesthor/dominio';
import type { Reloj } from '../../../compartido/aplicacion/puertos/reloj';
import type { ContextoEmpresa } from '../../../compartido/dominio/contexto-empresa';
import type { EventoDominio } from '../../../compartido/dominio/evento-dominio';
import { type ErrorFolio, errorFolio } from '../dominio/errores-folio';
import { type Cuenta, estaLlena, estaVigente, type Totales } from '../dominio/folio';
import { claseDe, mismoMovimiento, type MovimientoNuevo } from '../dominio/movimiento';
import type { RepositorioFolios } from './puertos/folios';
import { hoyEnHotel, type VistaFolio, vistaDe } from './vista-folio';

interface Reglas {
  /** Una que terminó o se canceló responde igual que si no existiera. */
  readonly soloVigentes: boolean;
  /** Lo que impide anotarlo tal como está la cuenta; null si se puede. */
  readonly impedimento: (folio: VistaFolio, hoy: Fecha) => ErrorFolio | null;
  readonly evento: (
    cuenta: Cuenta,
    despues: Totales,
  ) => Pick<EventoDominio<object>, 'tipo' | 'carga'>;
}

/**
 * Lo que comparten un consumo, un pago y una devolución: con el turno tomado, primero se busca el id, para que un
 * reintento reciba la cuenta de hoy aunque ya no se pudiera anotar; después se comprueba y se guarda junto con su evento.
 */
export function anotar(
  folios: RepositorioFolios,
  reloj: Reloj,
  contexto: ContextoEmpresa,
  nuevo: MovimientoNuevo,
  { soloVigentes, impedimento, evento }: Reglas,
): Promise<Resultado<VistaFolio, ErrorFolio>> {
  return folios.cambiar<VistaFolio>(contexto, async (cambios) => {
    const leida = await cambios.retener(nuevo.reservaId);
    const instante = reloj.ahora();
    const hoy: Fecha = hoyEnHotel(instante);
    if (!leida) return fallo(errorFolio('folio.reserva_no_encontrada'));
    const antes = vistaDe(leida, hoy);
    const previo = await cambios.movimiento(nuevo.id);
    // Antes que la vigencia: decir que no existe a quien ya lo anotó haría que lo cobre otra vez por fuera.
    if (previo && mismoMovimiento(previo, nuevo)) return exito(antes);
    if (soloVigentes && !estaVigente(leida.cuenta, hoy)) {
      return fallo(errorFolio('folio.reserva_no_encontrada'));
    }
    if (previo) return fallo(errorFolio('folio.id_en_uso'));
    const problema =
      impedimento(antes, hoy) ??
      (estaLlena(leida.movimientos, claseDe(nuevo)) ? errorFolio('folio.lleno') : null);
    if (problema) return fallo(problema);
    // De último: nadie abre una caja para un cobro que igual no se podía. Con cualquier medio: lo que no pasa por una caja no lo cuenta nadie (ADR-0030).
    if (nuevo.tipo === 'pago' && !(await cambios.tieneCaja())) {
      return fallo(errorFolio('folio.caja_cerrada'));
    }
    const anotado = await cambios.anotar(nuevo);
    const despues = vistaDe({ ...leida, movimientos: [...leida.movimientos, anotado] }, hoy);
    const { tipo, carga } = evento(leida.cuenta, despues.totales);
    await cambios.registrar({
      tipo,
      ocurridoEn: instante,
      carga: {
        ...{ reservaId: nuevo.reservaId, movimientoId: nuevo.id },
        ...{ numero: leida.cuenta.numero, huespedId: leida.cuenta.huespedId },
        ...carga,
        saldo: despues.totales.saldo,
      },
    });
    return exito(despues);
  });
}
