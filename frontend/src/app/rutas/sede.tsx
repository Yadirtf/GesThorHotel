import { createFileRoute, Navigate, useNavigate } from '@tanstack/react-router';

import { EsqueletoTexto } from '@/compartido/ui/esqueleto';
import { Pagina } from '@/compartido/ui/pagina';
import { AvisoErrorAcceso, PaginaElegirSede, useAcceso } from '@/funcionalidades/acceso';
import { useVisita } from '@/funcionalidades/soporte';

import { destinoSeguro, leerVolver } from '../navegacion/volver';
import { SinSedesQueMirar } from '../soporte/inicio-soporte';

function RutaSede() {
  const estado = useAcceso();
  const navegar = useNavigate();
  const { volver } = Route.useSearch();
  const mirando = useVisita() !== null;
  if (estado.estado === 'sin-sesion') return <Navigate to="/entrar" replace />;
  return (
    <Pagina ancho="angosta">
      {estado.estado === 'listo' && mirando && estado.acceso.sedes.length === 0 ? (
        <SinSedesQueMirar />
      ) : estado.estado === 'listo' ? (
        <PaginaElegirSede
          soloMira={mirando}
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
