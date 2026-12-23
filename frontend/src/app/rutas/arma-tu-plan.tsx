import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';

import {
  PaginaArmador,
  type PedidoPlan,
  useActualizarOferta,
} from '@/funcionalidades/armador-plan';
import { BotonPagarPlan } from '@/funcionalidades/pago-plan';
import { useSesion } from '@/funcionalidades/sesion';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { ENLACE_WHATSAPP, enlaceWhatsappCon } from '../hoteles/contacto';
import { EnlacePlanes } from '../navegacion/pantalla-consola';

interface Busqueda {
  /** El plan elegido. */
  readonly con?: string;
  /** Las sedes y lo que suman. */
  readonly plan?: string;
}

function RutaArmador() {
  const enDireccion = Route.useSearch();
  const navegar = useNavigate();
  return (
    <PaginaArmador
      {...enDireccion}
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
      enlaceSeguir={(pedido) => <Seguir pedido={pedido} />}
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

function Volver() {
  const { sesion } = useSesion();
  // Quien administra los planes llega desde la consola, a ver cómo quedaron.
  if (sesion.estado === 'activa' && sesion.perfil.operador) return <EnlacePlanes />;
  // La página de presentación es otro documento, sin la app: se llega con un enlace normal.
  return (
    <a href="/hoteles" className={clasesEnlaceTexto}>
      Volver a GesThorHotel
    </a>
  );
}

function Seguir({ pedido }: { readonly pedido: PedidoPlan | null }) {
  const { sesion } = useSesion();
  const navegar = useNavigate();
  const actualizarPrecios = useActualizarOferta();
  if (sesion.estado === 'activa') {
    return (
      <>
        <Link to="/" className={clasesEnlaceBoton}>
          Ir a Inicio
        </Link>
        {/* Mientras Wompi esté en modo de prueba, solo lo ve quien administra GesThorHotel (ADR-0021). */}
        {sesion.perfil.operador ? (
          <BotonPagarPlan
            pedido={pedido}
            alActualizarPrecios={actualizarPrecios}
            alCrear={(ordenId) => void navegar({ to: '/pagar/$ordenId', params: { ordenId } })}
          />
        ) : null}
      </>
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
  validateSearch: ({ con, plan }: Record<string, unknown>): Busqueda => ({
    ...(typeof con === 'string' ? { con } : {}),
    ...(typeof plan === 'string' || typeof plan === 'number' ? { plan: String(plan) } : {}),
  }),
  component: RutaArmador,
});
