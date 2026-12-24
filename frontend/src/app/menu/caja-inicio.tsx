import { Link } from '@tanstack/react-router';

import { useAcceso } from '@/funcionalidades/acceso';
import { CajaEnInicio } from '@/funcionalidades/caja';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';

/** En Inicio, la caja abierta de quien cobra (#97). Con PIN no: la caja pide la contraseña. */
export function CajaInicio({ olvidada = false }: { readonly olvidada?: boolean }) {
  const { sesion } = useSesion();
  const estado = useAcceso();
  if (sesion.estado !== 'activa' || sesion.perfil.conPin) return null;
  if (estado.estado !== 'listo' || !estado.sede?.permisos.includes('folios.gestionar')) return null;
  return (
    <CajaEnInicio
      sedeId={estado.sede.sedeId}
      olvidada={olvidada}
      sugerirAbrir={!estado.sede.permisos.includes('caja.supervisar')}
      enlaceCaja={(texto) => (
        <Link to="/caja" className={clasesEnlaceTexto}>
          {texto}
        </Link>
      )}
      enlaceCerrar={(turnoId) => (
        <Link to="/caja/$turnoId/cerrar" params={{ turnoId }} className={clasesEnlaceSecundario}>
          Contar y cerrar
        </Link>
      )}
    />
  );
}
