import { createFileRoute, Navigate } from '@tanstack/react-router';

import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { Pagina } from '@/compartido/ui/pagina';
import { useSesion } from '@/funcionalidades/sesion';
import { PaginaCuenta } from '@/funcionalidades/verificacion';

/** Tu cuenta (#176): de la persona, no del hotel, así que no pide elegir sede. */
function RutaCuenta() {
  const { sesion } = useSesion();
  if (sesion.estado === 'anonima') return <Navigate to="/entrar" replace />;
  return (
    <Pagina ancho="angosta">
      {sesion.estado === 'activa' ? <PaginaCuenta /> : <EsqueletoTexto lineas={4} />}
    </Pagina>
  );
}

export const Route = createFileRoute('/cuenta')({
  component: RutaCuenta,
});
