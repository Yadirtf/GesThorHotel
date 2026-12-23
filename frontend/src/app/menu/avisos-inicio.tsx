import { useAcceso } from '@/funcionalidades/acceso';
import { AvisosDeModulos } from '@/funcionalidades/cortesias';

/** En Inicio, lo que el dueño debe saber de sus módulos de prueba o de regalo (#74). A nadie más se le pregunta. */
export function AvisosInicio() {
  const estado = useAcceso();
  if (estado.estado !== 'listo' || !estado.sede?.permisos.includes('suscripcion.ver')) return null;
  return <AvisosDeModulos sedes={estado.acceso.sedes} />;
}
