import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useCallback } from 'react';

import { PaginaArmador } from '@/funcionalidades/armador-plan';
import { useSesion } from '@/funcionalidades/sesion';

import { clasesEnlaceSecundario, clasesEnlaceTexto } from '../componentes/enlace-boton';
import { VolverAInicio } from '../componentes/volver-a-inicio';
import { SeguirConPlan, useSedesPorPagar } from '../navegacion/seguir-con-plan';
import { ENLACE_WHATSAPP, enlaceWhatsappCon } from '../hoteles/contacto';
import { EnlacePlanes } from '../navegacion/pantalla-consola';
import { useContarVisita } from '../navegacion/use-contar-visita';
import { volverAlArmador } from '../navegacion/volver';

interface Busqueda {
  /** El plan elegido. */
  readonly con?: string;
  /** Las sedes y lo que suman. */
  readonly plan?: string;
}

function RutaArmador() {
  const enDireccion = Route.useSearch();
  const navegar = useNavigate();
  const sedes = useSedesPorPagar();
  const contar = useContarVisita();
  const alVer = useCallback(
    (que: 'precios' | 'total') => {
      contar(que === 'precios' ? 'armador-abierto' : 'armador-precio');
    },
    [contar],
  );
  return (
    <PaginaArmador
      {...enDireccion}
      sedes={sedes}
      alVer={alVer}
      alCambiar={(nuevo) =>
        void navegar({
          to: '/arma-tu-plan',
          search: nuevo,
          replace: true,
          resetScroll: false,
        })
      }
      enlaceVolver={<Volver />}
      enlaceLoQueViene={
        <a href="/hoteles#plan" className="font-semibold text-primario underline">
          Ver lo que viene
        </a>
      }
      enlaceSedes={
        <Link to="/sedes" className="font-semibold text-primario underline">
          Sedes
        </Link>
      }
      enlaceSeguir={(pedido, falta) => (
        <SeguirConPlan pedido={pedido} falta={falta} volver={volverAlArmador(enDireccion)} />
      )}
      enlaceWhatsapp={(resumen) => (
        <a
          href={resumen === null ? ENLACE_WHATSAPP : enlaceWhatsappCon(resumen)}
          rel="noopener noreferrer"
          className={clasesEnlaceSecundario}
          onClick={() => {
            if (resumen !== null) contar('armador-whatsapp');
          }}
        >
          {resumen === null ? 'Escríbenos por WhatsApp' : 'Enviar este plan por WhatsApp'}
        </a>
      )}
    />
  );
}

function Volver() {
  const { sesion } = useSesion();
  // Quien administra los planes llega desde la consola, a ver cómo quedaron.
  if (sesion.estado === 'activa' && sesion.perfil.operador) return <EnlacePlanes />;
  if (sesion.estado === 'activa') return <VolverAInicio />;
  // La página de presentación es otro documento, sin la app: se llega con un enlace normal.
  return (
    <a href="/hoteles" className={clasesEnlaceTexto}>
      Volver a GesThorHotel
    </a>
  );
}

export const Route = createFileRoute('/arma-tu-plan')({
  // El enrutador lee «?plan=20» como número: se vuelve texto. Qué significa lo decide la funcionalidad.
  validateSearch: ({ con, plan }: Record<string, unknown>): Busqueda => ({
    ...(typeof con === 'string' ? { con } : {}),
    ...(typeof plan === 'string' || typeof plan === 'number' ? { plan: String(plan) } : {}),
  }),
  component: RutaArmador,
});
