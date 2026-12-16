import { createFileRoute, Navigate, useNavigate } from '@tanstack/react-router';

import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { Pagina } from '@/compartido/ui/pagina';
import { AvisoErrorAcceso, PaginaElegirSede, useAcceso } from '@/funcionalidades/acceso';

import { destinoSeguro, leerVolver } from '../navegacion/volver';

function RutaSede() {
  const estado = useAcceso();
  const navegar = useNavigate();
  const { volver } = Route.useSearch();
  if (estado.estado === 'sin-sesion') return <Navigate to="/entrar" replace />;
  return (
    <Pagina ancho="angosta">
      {estado.estado === 'listo' ? (
        <PaginaElegirSede
          acceso={estado.acceso}
          actual={estado.sede?.sedeId ?? null}
          alElegir={(sedeId) => {
            estado.elegir(sedeId);
            void navegar({ href: destinoSeguro(volver), replace: true });
          }}
        />
      ) : estado.estado === 'error' ? (
        <AvisoErrorAcceso estado={estado} />
      ) : (
        <EsqueletoTexto lineas={4} />
      )}
    </Pagina>
  );
}

export const Route = createFileRoute('/sede')({
  validateSearch: leerVolver,
  component: RutaSede,
});
