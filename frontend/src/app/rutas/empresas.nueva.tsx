import { createFileRoute, Link, useRouterState } from '@tanstack/react-router';

import { PaginaNuevaCompania } from '@/funcionalidades/companias';
import { usePonerEmpresa } from '@/funcionalidades/reservas';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import {
  EnlaceCompanias,
  EnlaceLoQueSeLlenaba,
  PantallaCompanias,
  useFormularioDeCompanias,
} from '../navegacion/pantalla-companias';

function RutaNuevaEmpresa() {
  return (
    <PantallaCompanias volver="/empresas/nueva" ancho="angosta">
      {({ sede }) => (
        <Nueva sedeId={sede.sedeId} puedeFiar={sede.permisos.includes('companias.fiar')} />
      )}
    </PantallaCompanias>
  );
}

/** Al terminar se vuelve a la lista, o a lo que se estaba llenando, con la empresa ya puesta. */
function Nueva({ sedeId, puedeFiar }: { readonly sedeId: string; readonly puedeFiar: boolean }) {
  const { alPendiente, volver, seguirCon } = useFormularioDeCompanias();
  const para = useRouterState({ select: (s) => s.location.state.empresaPara });
  const ponerEmpresa = usePonerEmpresa(sedeId);
  return (
    <PaginaNuevaCompania
      puedeFiar={puedeFiar}
      enlaceVolver={para ? <EnlaceLoQueSeLlenaba para={para} /> : <EnlaceCompanias />}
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
        const { companiaId, nit, razonSocial } = registrada;
        if (para) {
          ponerEmpresa(para, { companiaId, nit, razonSocial });
          seguirCon(para);
        } else volver({ texto: `Registraste ${razonSocial}` });
      }}
    />
  );
}

export const Route = createFileRoute('/empresas/nueva')({
  component: RutaNuevaEmpresa,
});
