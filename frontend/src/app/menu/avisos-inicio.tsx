import { useAcceso } from '@/funcionalidades/acceso';
import { AvisosDeModulos } from '@/funcionalidades/cortesias';
import { AvisoPagoEnProceso } from '@/funcionalidades/pago-plan';

import { EnlaceMiPago } from '../navegacion/enlaces-pago';

/** En Inicio, lo que el dueño debe saber de su pago a medias (#82) y de sus módulos de prueba o de regalo (#74). A nadie más se le pregunta. */
export function AvisosInicio() {
  const estado = useAcceso();
  if (estado.estado !== 'listo' || !estado.sede?.permisos.includes('suscripcion.ver')) return null;
  return (
    <>
      <AvisoPagoEnProceso enlace={(ordenId) => <EnlaceMiPago ordenId={ordenId} />} />
      <AvisosDeModulos sedes={estado.acceso.sedes} />
    </>
  );
}
