import type { Detalle } from './actividad';
import { compania, con, type Contar } from './verbos';

const deEmpresa = (que: string): Contar => con(que, 'de la empresa', 'de una empresa');

/** Lo que pasa con las empresas y agencias, y lo que pagan (#92, #101). */
export const DE_LAS_EMPRESAS = {
  'companias.compania-creada': compania('registró'),
  'companias.compania-actualizada': ({ referencia }: Detalle) =>
    `cambió los datos de ${referencia ? `la empresa ${referencia}` : 'una empresa'}`,
  'companias.compania-archivada': compania('archivó'),
  'companias.compania-reactivada': compania('volvió a usar'),
  'folios.pago-de-empresa-registrado': deEmpresa('registró un pago'),
  'folios.pago-de-empresa-anulado': deEmpresa('anuló un pago'),
  'folios.retencion-registrada': deEmpresa('registró una retención'),
  'folios.retencion-anulada': deEmpresa('anuló una retención'),
};
