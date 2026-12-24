import { Link, useNavigate } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { ConPermisoCompanias, type HechoCompania } from '@/funcionalidades/companias';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PantallaTrabajo, type PropiedadesPantallaTrabajo } from './pantalla-trabajo';
import { useSalidaConAviso } from './use-salida-con-aviso';

/** Marco de las pantallas de empresas y agencias: con sesión, sede y permiso para manejarlas. */
export function PantallaCompanias({ children, ...marco }: PropiedadesPantallaTrabajo) {
  return (
    <PantallaTrabajo {...marco}>
      {(acceso) => (
        <ConPermisoCompanias
          acceso={acceso}
          enlaceInicio={
            <Link to="/" className={clasesEnlaceSecundario}>
              Ir a Inicio
            </Link>
          }
        >
          {children(acceso)}
        </ConPermisoCompanias>
      )}
    </PantallaTrabajo>
  );
}

/** «← Empresas y agencias», arriba del título: la salida sin guardar nada. */
export function EnlaceCompanias() {
  return (
    <Link to="/empresas" className={`${clasesEnlaceTexto} gap-2`}>
      <Icono nombre="flecha" className="rotate-180" />
      Empresas y agencias
    </Link>
  );
}

/** Pregunta antes de perder lo escrito y, al terminar, vuelve a la lista con lo hecho. */
export function useFormularioDeCompanias() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso();
  const volver = (companiaHecha: HechoCompania) =>
    void navegar({ to: '/empresas', state: { companiaHecha }, ignoreBlocker: true });
  const volverALaReserva = () =>
    void navegar({
      to: '/reservas/nueva',
      state: (antes) => ({ ...antes, paraReserva: false }),
      ignoreBlocker: true,
    });
  return { alPendiente, volver, volverALaReserva };
}
