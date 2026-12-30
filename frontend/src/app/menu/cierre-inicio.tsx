import { Link } from '@tanstack/react-router';

import { useAcceso } from '@/funcionalidades/acceso';
import { CierreEnInicio } from '@/funcionalidades/cierre-dia';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceTexto } from '../componentes/enlace-boton';

/** En Inicio, los días que faltan por cerrar (#109). Con PIN no: cerrar pide la contraseña. */
export function CierreInicio() {
  const { sesion } = useSesion();
  const estado = useAcceso();
  if (sesion.estado !== 'activa' || sesion.perfil.conPin) return null;
  if (estado.estado !== 'listo' || !estado.sede?.permisos.includes('reservas.gestionar')) {
    return null;
  }
  return (
    <CierreEnInicio
      sedeId={estado.sede.sedeId}
      enlace={(texto) => (
        <Link to="/cierre-dia" className={clasesEnlaceTexto}>
          {texto}
        </Link>
      )}
    />
  );
}
