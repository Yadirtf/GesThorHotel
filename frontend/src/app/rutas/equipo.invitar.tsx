import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaInvitar } from '@/funcionalidades/equipo';

import { Icono } from '@/compartido/ui/iconos';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { PantallaTrabajo } from '../navegacion/pantalla-trabajo';
import { SiguientePaso } from '../navegacion/siguiente-paso';

function RutaInvitar() {
  return (
    <PantallaTrabajo volver="/equipo/invitar" ancho="angosta">
      {(acceso) => (
        <PaginaInvitar
          acceso={acceso}
          enlaceVolver={
            <Link to="/equipo" className={`${clasesEnlaceTexto} gap-2`}>
              <Icono nombre="flecha" className="rotate-180" />
              Tu equipo
            </Link>
          }
          enlaceEquipo={
            <SiguientePaso
              tras="equipo"
              className={clasesEnlaceSecundario}
              habitual={
                <Link to="/equipo" className={clasesEnlaceSecundario}>
                  Volver a Tu equipo
                </Link>
              }
              alCompletar={
                <Link to="/reservas/nueva" className={clasesEnlaceSecundario}>
                  Crear una reserva
                </Link>
              }
            />
          }
        />
      )}
    </PantallaTrabajo>
  );
}

export const Route = createFileRoute('/equipo/invitar')({
  component: RutaInvitar,
});
