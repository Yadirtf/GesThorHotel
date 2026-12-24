import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';

import { Icono } from '@/compartido/ui/iconos';
import { type CompaniaOpcion, PaginaNuevaCompania } from '@/funcionalidades/companias';
import { usePonerEmpresa } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import {
  EnlaceCompanias,
  PantallaCompanias,
  useFormularioDeCompanias,
} from '../navegacion/pantalla-companias';

function RutaNuevaEmpresa() {
  return (
    <PantallaCompanias volver="/empresas/nueva" ancho="angosta">
      {({ sede }) => <Nueva sedeId={sede.sedeId} />}
    </PantallaCompanias>
  );
}

/** Al terminar se vuelve a la lista, o a la reserva desde la que se vino, con la empresa ya puesta. */
function Nueva({ sedeId }: { readonly sedeId: string }) {
  const { alPendiente, volver, volverALaReserva } = useFormularioDeCompanias();
  const paraReserva = useRouterState({ select: (s) => s.location.state.paraReserva === true });
  const ponerEmpresa = usePonerEmpresa(sedeId);
  const usar = ({ companiaId, nit, razonSocial }: CompaniaOpcion) => {
    ponerEmpresa({ companiaId, nit, razonSocial });
    volverALaReserva();
  };
  return (
    <PaginaNuevaCompania
      enlaceVolver={paraReserva ? <EnlaceReserva /> : <EnlaceCompanias />}
      enlaceRepetida={({ companiaId, razonSocial }) => (
        <Link
          to="/empresas/$companiaId"
          params={{ companiaId }}
          // Lo escrito es de una empresa que ya existe: no hay nada que perder.
          ignoreBlocker
          className={`${clasesEnlaceSecundario} h-auto max-w-full py-2 whitespace-normal`}
        >
          Ver {razonSocial}
        </Link>
      )}
      alPendiente={alPendiente}
      alTerminar={(registrada) => {
        if (paraReserva) usar(registrada);
        else volver({ texto: `Registraste ${registrada.razonSocial}` });
      }}
    />
  );
}

/** «← La reserva»: sigue como se dejó. */
const EnlaceReserva = () => (
  <Link
    to="/reservas/nueva"
    state={(antes) => ({ ...antes, paraReserva: false })}
    className={`${clasesEnlaceTexto} gap-2`}
  >
    <Icono nombre="flecha" className="rotate-180" />
    La reserva
  </Link>
);

export const Route = createFileRoute('/empresas/nueva')({
  component: RutaNuevaEmpresa,
});
