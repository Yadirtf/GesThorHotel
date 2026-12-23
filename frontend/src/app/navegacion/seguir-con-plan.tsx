import { Link, useNavigate } from '@tanstack/react-router';

import { useAcceso, useRefrescarAcceso } from '@/funcionalidades/acceso';
import { type PedidoPlan, useActualizarOferta } from '@/funcionalidades/armador-plan';
import { BotonPagarPlan } from '@/funcionalidades/pago-plan';
import { useSesion } from '@/funcionalidades/sesion';

import {
  clasesEnlaceBoton,
  clasesEnlaceSecundario,
  clasesEnlaceTexto,
} from '../componentes/enlace-boton';
import { useContarVisita } from './use-contar-visita';
import type { Destino } from './volver';

/**
 * Las sedes por las que pagaría quien mira el armador, o null si no puede pagar. Mientras Wompi esté en modo de prueba
 * solo paga quien administra GesThorHotel (ADR-0021).
 */
export function useSedesPorPagar() {
  const { sesion } = useSesion();
  const estado = useAcceso();
  const opera = sesion.estado === 'activa' && sesion.perfil.operador;
  return opera && estado.estado === 'listo' && estado.acceso.esDueno ? estado.acceso.sedes : null;
}

/** Qué hacer con el plan armado: crear la cuenta, entrar o, quien ya puede, pagarlo. */
export function SeguirConPlan({
  pedido,
  falta,
  volver,
}: {
  readonly pedido: PedidoPlan | null;
  /** Lo que falta de las sedes para poder pagar. */
  readonly falta: string | null;
  /** El armador con este plan. */
  readonly volver: Destino;
}) {
  const { sesion } = useSesion();
  const sedes = useSedesPorPagar();
  if (sesion.estado !== 'activa') return <SinCuenta volver={volver} />;
  return (
    <>
      <Link to="/" className={clasesEnlaceBoton}>
        Ir a Inicio
      </Link>
      {sedes ? (
        <Pagar pedido={pedido} falta={falta} volver={volver} />
      ) : (
        <p className="text-detalle text-texto-suave">
          Todavía no se puede pagar en línea. Si quieres contratar, envíanos este plan por WhatsApp.
        </p>
      )}
    </>
  );
}

function SinCuenta({ volver }: { readonly volver: Destino }) {
  const contar = useContarVisita();
  return (
    <>
      <Link
        to="/registro"
        search={{ volver }}
        className={clasesEnlaceBoton}
        onClick={() => {
          contar('armador-cuenta');
        }}
      >
        Crear mi cuenta gratis
      </Link>
      <Link to="/entrar" search={{ volver }} className={clasesEnlaceTexto}>
        Ya tengo cuenta: entrar
      </Link>
      <p className="text-detalle text-texto-suave">Crear la cuenta no contrata este plan.</p>
    </>
  );
}

function Pagar({
  pedido,
  falta,
  volver,
}: {
  readonly pedido: PedidoPlan | null;
  readonly falta: string | null;
  readonly volver: Destino;
}) {
  const estado = useAcceso();
  const navegar = useNavigate();
  const actualizarPrecios = useActualizarOferta();
  const actualizarSedes = useRefrescarAcceso();
  if (falta) return <p className="text-detalle text-texto-suave">{falta}</p>;
  // Toda petición de trabajo dice en qué sede se está: con varias, primero se elige.
  if (pedido && estado.estado === 'listo' && !estado.sede) {
    return (
      <Link to="/sede" search={{ volver }} className={clasesEnlaceSecundario}>
        Elegir sede para pagar
      </Link>
    );
  }
  return (
    <BotonPagarPlan
      pedido={pedido}
      alActualizarPrecios={actualizarPrecios}
      alActualizarSedes={() => void actualizarSedes()}
      alCrear={(ordenId) => void navegar({ to: '/pagar/$ordenId', params: { ordenId } })}
    />
  );
}
