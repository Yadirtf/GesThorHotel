import { createFileRoute, Link } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { PaginaEquipo } from '@/funcionalidades/equipo';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';

function RutaEquipo() {
  return (
    <PantallaTrabajo volver="/equipo">
      {(acceso) => (
        <>
          <PaginaEquipo
            acceso={acceso}
            enlaceInvitar={
              <Link to="/equipo/invitar" className={clasesEnlaceBoton}>
                <Icono nombre="mas" />
                Invitar a alguien
              </Link>
            }
            enlaceMiembro={(miembro) => (
              <Link
                to="/equipo/$miembroId"
                params={{ miembroId: miembro.miembroId }}
                className={clasesEnlaceSecundario}
                aria-label={`Gestionar a ${miembro.nombre}`}
              >
                Gestionar
              </Link>
            )}
          />
          {acceso.puede('dispositivos.gestionar') ? (
            <p>
              ¿Varias personas usan el mismo computador o celular?{' '}
              <Link to="/equipo/dispositivos" className={clasesEnlaceTexto}>
                Dispositivos compartidos
              </Link>
            </p>
          ) : null}
        </>
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/equipo/')({
  component: RutaEquipo,
});
