import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';

import { useSesion } from '@/funcionalidades/sesion';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { PaginaNoEncontrada } from '../componentes/pagina-no-encontrada';
import { ARMADOR_ABIERTO } from '../hoteles/armador';
import { ENLACE_WHATSAPP, enlaceWhatsappCon } from '../hoteles/contacto';

interface Busqueda {
  readonly plan?: string;
}

/**
 * Cerrada, nada importa la funcionalidad y sus precios no salen en ningún archivo público. Un import normal los
 * dejaría a la vista de quien los busque; `plugins/precios-ocultos.ts` detiene la compilación si vuelve a pasar.
 */
const PaginaArmador = ARMADOR_ABIERTO
  ? lazy(async () => ({
      default: (await import('@/funcionalidades/armador-plan')).PaginaArmador,
    }))
  : PaginaNoEncontrada;

function RutaSiAbierta() {
  return ARMADOR_ABIERTO ? (
    <Suspense>
      <RutaArmador />
    </Suspense>
  ) : (
    <PaginaNoEncontrada />
  );
}

function RutaArmador() {
  const { plan } = Route.useSearch();
  const navegar = useNavigate();
  return (
    <PaginaArmador
      plan={plan}
      alCambiar={(nuevo) =>
        void navegar({
          to: '/arma-tu-plan',
          search: nuevo === undefined ? {} : { plan: nuevo },
          replace: true,
          resetScroll: false,
        })
      }
      // La página de presentación es otro documento, sin la app: se llega con un enlace normal.
      enlaceVolver={
        <a href="/hoteles" className={clasesEnlaceTexto}>
          Volver a GesThorHotel
        </a>
      }
      enlaceLoQueViene={
        <a href="/hoteles#plan" className="font-semibold text-primario underline">
          Ver lo que viene
        </a>
      }
      enlaceSeguir={<Seguir />}
      enlaceWhatsapp={(resumen) => (
        <a
          href={resumen === null ? ENLACE_WHATSAPP : enlaceWhatsappCon(resumen)}
          rel="noopener noreferrer"
          className={clasesEnlaceSecundario}
        >
          {resumen === null ? 'Escríbenos por WhatsApp' : 'Enviar este plan por WhatsApp'}
        </a>
      )}
    />
  );
}

function Seguir() {
  const { sesion } = useSesion();
  if (sesion.estado === 'activa') {
    return (
      <Link to="/" className={clasesEnlaceBoton}>
        Ir a Inicio
      </Link>
    );
  }
  return (
    <>
      <Link to="/registro" className={clasesEnlaceBoton}>
        Crear mi cuenta gratis
      </Link>
      <p className="text-detalle text-texto-suave">Crear la cuenta no contrata este plan.</p>
    </>
  );
}

export const Route = createFileRoute('/arma-tu-plan')({
  // El enrutador lee «?plan=20» como número: se vuelve texto. Qué significa lo decide la funcionalidad.
  validateSearch: ({ plan }: Record<string, unknown>): Busqueda =>
    typeof plan === 'string' || typeof plan === 'number' ? { plan: String(plan) } : {},
  component: RutaSiAbierta,
});
