import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { PaginaRepartir } from '@/funcionalidades/limpieza';

import { clasesEnlaceBoton, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

const PREGUNTA = 'El reparto no se ha guardado. ¿Salir sin guardarlo?';

function RutaRepartir() {
  const navegar = useNavigate();
  const alPendiente = useSalidaConAviso(PREGUNTA);
  return (
    <PantallaTrabajo volver="/limpieza/repartir" ancho="ancha">
      {({ sede }) => (
        <PaginaRepartir
          key={sede.sedeId}
          sede={sede}
          alPendiente={alPendiente}
          alTerminar={(hecho) =>
            void navegar({ to: '/limpieza', state: { limpiezaHecho: hecho }, ignoreBlocker: true })
          }
          enlaceVolver={
            <Link to="/limpieza" className={`${clasesEnlaceTexto} gap-2`}>
              <Icono nombre="flecha" className="rotate-180" />
              Limpieza
            </Link>
          }
          enlaceInvitar={
            <Link to="/equipo/invitar" className={clasesEnlaceBoton}>
              Invitar a alguien
            </Link>
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/limpieza/repartir')({
  component: RutaRepartir,
});
