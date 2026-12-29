import { textoDinero } from '@/compartido/ui/dinero-escrito';

import { estaDividida } from '../dominio/cuentas';
import type { Folio } from '../dominio/folio';
import type { Acciones } from './use-acciones';

interface Quedo {
  readonly id: string;
  readonly titulo: string;
  /** Quedó, y al volver a leer otra persona ya lo había anulado. */
  readonly anulado?: boolean;
  /** Lo mismo con lo que se pasó a la empresa: el huésped vuelve a deberlo. */
  readonly deshicieron?: boolean;
  readonly anulacion?: boolean;
}

/** Lo último primero: lo que se vuelve a anotar va después de anular. */
export function loQueQuedo(
  { consumo, pago, devolucion, anular, dividir, porAnular, ...empresa }: Acciones,
  folio: Folio,
  anticipo: boolean,
): Quedo | null {
  const { movimientos } = folio;
  if (dividir.hecho) {
    return {
      id: dividir.hecho.movimientoId,
      titulo: estaDividida(folio)
        ? 'Guardamos quién paga cada cosa'
        : 'Volvió a ser una sola cuenta',
    };
  }
  const deEmpresa = loDeLaEmpresa(empresa);
  if (deEmpresa) return deEmpresa;
  const anotado = pago.hecho ?? devolucion.hecho ?? consumo.hecho;
  if (anotado) {
    const { movimientoId: id, monto } = anotado;
    const que =
      'concepto' in anotado
        ? anotado.concepto
        : `${'aFavorVisto' in anotado ? 'la devolución' : anticipo ? 'el anticipo' : 'el pago'} de ${textoDinero(monto)}`;
    // Se perdió la respuesta, y al volver a leer otra persona ya lo había anulado.
    if (movimientos.some((m) => m.id === id && m.anulado)) {
      return {
        id,
        titulo: `${devolucion.hecho ? 'Quedó anotada' : 'Quedó anotado'} y después anularon ${que}`,
        anulado: true,
      };
    }
    return { id, titulo: `${consumo.hecho === anotado ? 'Agregamos' : 'Registramos'} ${que}` };
  }
  if (!anular.hecho || !porAnular) return null;
  const { id, tipo, concepto, monto } = porAnular;
  return {
    id: `anulado-${id}`,
    titulo: `Anulamos ${concepto ?? `${tipo === 'pago' ? 'el pago' : 'la devolución'} de ${textoDinero(monto)}`}`,
    anulacion: true,
  };
}

function loDeLaEmpresa({
  pasar,
  pasado,
  deshacer,
  porDeshacer,
}: Pick<Acciones, 'pasar' | 'pasado' | 'deshacer' | 'porDeshacer'>): Quedo | null {
  if (pasar.hecho) {
    const { movimientoId: id } = pasar.hecho;
    const { razonSocial } = pasado ?? pasar.hecho;
    if (pasado?.deshecho) {
      return {
        id: `${id}-deshecho`,
        titulo: `La cuenta pasó a ${razonSocial ?? 'la empresa'} y después lo deshicieron`,
        deshicieron: true,
      };
    }
    return { id, titulo: `Pasaste la cuenta a ${razonSocial ?? 'la empresa'}` };
  }
  if (!deshacer.hecho) return null;
  const { razonSocial = null, monto } = porDeshacer ?? {};
  return {
    id: `deshecho-${deshacer.hecho.movimientoId}`,
    titulo: `${razonSocial ?? 'La empresa'} ya no debe ${monto ? `esos ${textoDinero(monto)}` : 'ese valor'}`,
  };
}
