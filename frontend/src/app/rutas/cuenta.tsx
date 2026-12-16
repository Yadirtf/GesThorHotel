import { createFileRoute, Navigate, useBlocker } from '@tanstack/react-router';
import { useState } from 'react';

import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { Pagina } from '@/compartido/ui/pagina';
import { useSesion } from '@/funcionalidades/sesion';
import { PaginaCuenta } from '@/funcionalidades/verificacion';

const AVISO_SALIR =
  'Si sales ahora perderás los códigos nuevos (o el cambio de celular) y tendrás que empezar de nuevo. ¿Salir?';

/** Tu cuenta (#176): de la persona, no del hotel, así que no pide elegir sede. */
function RutaCuenta() {
  const { sesion } = useSesion();
  const [pendiente, setPendiente] = useState(false);
  // Los códigos nuevos y el QR del celular nuevo no se pueden volver a ver: se pregunta antes de salir.
  useBlocker({ shouldBlockFn: () => !window.confirm(AVISO_SALIR), disabled: !pendiente });
  if (sesion.estado === 'anonima') return <Navigate to="/entrar" replace />;
  return (
    <Pagina ancho="angosta">
      {sesion.estado === 'activa' ? (
        <PaginaCuenta alPendiente={setPendiente} />
      ) : (
        <EsqueletoTexto lineas={4} />
      )}
    </Pagina>
  );
}

export const Route = createFileRoute('/cuenta')({
  component: RutaCuenta,
});
