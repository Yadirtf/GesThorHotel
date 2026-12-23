import { createFileRoute, Link } from '@tanstack/react-router';

import { PaginaNuevaCompania } from '@/funcionalidades/companias';

import { clasesEnlaceSecundario } from '../componentes/enlace-boton';
import {
  EnlaceCompanias,
  PantallaCompanias,
  useFormularioDeCompanias,
} from '../navegacion/pantalla-companias';

function RutaNuevaEmpresa() {
  const { alPendiente, volver } = useFormularioDeCompanias();
  return (
    <PantallaCompanias volver="/empresas/nueva" ancho="angosta">
      {() => (
        <PaginaNuevaCompania
          enlaceVolver={<EnlaceCompanias />}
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
          alTerminar={({ razonSocial }) => {
            volver({ texto: `Registraste ${razonSocial}` });
          }}
        />
      )}
    </PantallaCompanias>
  );
}

export const Route = createFileRoute('/empresas/nueva')({
  component: RutaNuevaEmpresa,
});
