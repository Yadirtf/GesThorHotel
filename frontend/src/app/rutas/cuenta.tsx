import { createFileRoute, Navigate } from '@tanstack/react-router';

import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { Pagina } from '@/compartido/ui/pagina';
import { SeccionPin } from '@/funcionalidades/pin';
import { ConContrasena, useSesion } from '@/funcionalidades/sesion';
import { PaginaCuenta } from '@/funcionalidades/verificacion';

import { VolverAInicio } from '../componentes/volver-a-inicio';
import { usePendientes } from '../navegacion/pendientes';
import { useSalidaConAviso } from '../navegacion/use-salida-con-aviso';

const AVISO_SALIR =
  'Si sales ahora perderás los códigos nuevos (o el cambio de celular) y tendrás que empezar de nuevo. ¿Salir?';

/** Tu cuenta (#176): de la persona, no del hotel, así que no pide elegir sede. */
function RutaCuenta() {
  const { sesion } = useSesion();
  const { confirmar } = usePendientes();
  // Los códigos nuevos y el QR del celular nuevo no se pueden volver a ver: se pregunta antes de salir.
  const setPendiente = useSalidaConAviso(AVISO_SALIR);
  if (sesion.estado === 'anonima') return <Navigate to="/entrar" replace />;
  return (
    <Pagina ancho="angosta">
      {sesion.estado === 'activa' ? (
        <ConContrasena volver={<VolverAInicio />} confirmar={confirmar}>
          <PaginaCuenta alPendiente={setPendiente}>
            <SeccionPin />
          </PaginaCuenta>
        </ConContrasena>
      ) : (
        <EsqueletoTexto lineas={4} />
      )}
    </Pagina>
  );
}

export const Route = createFileRoute('/cuenta')({
  component: RutaCuenta,
});
