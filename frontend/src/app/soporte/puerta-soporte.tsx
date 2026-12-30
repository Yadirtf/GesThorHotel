import { Navigate, useRouter, useRouterState } from '@tanstack/react-router';
import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Pagina } from '@/compartido/ui/pagina';
import { useSoporte } from '@/funcionalidades/soporte';

import { esDeLaConsola, seAbreASoporte } from './pantallas-abiertas';
import { useSinOtrasPestanas } from './use-sin-otras-pestanas';
import { VolviendoALaConsola } from './volviendo-a-la-consola';

/** Durante una visita de soporte solo pasan las pantallas de la lista; fuera de ella, todo sigue igual (#118). */
export function PuertaSoporte({ children }: { readonly children: ReactNode }) {
  const { visita } = useSoporte();
  if (visita.estado === 'saliendo') return <VolviendoALaConsola visita={visita} />;
  return visita.estado === 'mirando' ? <SoloLasAbiertas>{children}</SoloLasAbiertas> : children;
}

function SoloLasAbiertas({ children }: { readonly children: ReactNode }) {
  useSinOtrasPestanas();
  const enrutador = useRouter();
  const id = useRouterState({ select: (s) => s.matches.at(-1)?.routeId ?? '' });
  const conImportacion = useRouterState({ select: (s) => 'importacion' in s.location.search });
  // Al entrar se está en la ficha, y con «Atrás» se podría volver a ella: la consola no es del hotel que se mira.
  if (esDeLaConsola(id)) return <Navigate to="/" replace />;
  if (seAbreASoporte(id, conImportacion)) return children;
  return (
    <Pagina>
      <EstadoVacio
        nivel={1}
        icono="candado"
        titulo="Esta pantalla no se abre dando soporte"
        descripcion="Sirve para hacer cambios o muestra datos que soporte no ve. El hotel sí la abre."
        accion={
          <Boton
            variante="secundario"
            onClick={() => {
              if (enrutador.history.canGoBack()) enrutador.history.back();
              else void enrutador.navigate({ to: '/' });
            }}
          >
            Volver
          </Boton>
        }
      />
    </Pagina>
  );
}
