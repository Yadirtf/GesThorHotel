import { useMutation } from '@tanstack/react-query';
import { useRef } from 'react';

import { Boton } from '@/compartido/ui/boton';

import type { PedidoOrden } from '../aplicacion/puertos/servicio-pago';
import type { ErrorPago } from '../dominio/orden';
import { AvisoErrorPago } from './aviso-error-pago';
import { useServicioPago } from './contexto-pago';
import { PRECIO_CAMBIO_ARMANDO, SEDES_CAMBIARON_ARMANDO } from './textos-pago';

/** Guarda el plan armado como orden, con el precio que calcula el servidor, y lleva a pagarla (#75). */
export function BotonPagarPlan({
  pedido,
  alCrear,
  alActualizarPrecios,
  alActualizarSedes,
}: {
  /** null: al plan todavía le falta algo. */
  readonly pedido: Omit<PedidoOrden, 'ordenId'> | null;
  readonly alCrear: (ordenId: string) => void;
  readonly alActualizarPrecios: () => void;
  readonly alActualizarSedes: () => void;
}) {
  const { crear } = useServicioPago();
  /** El mismo plan conserva su id: reintentar sin internet no deja dos órdenes. */
  const ultima = useRef({ de: '', id: '' });
  const { mutate, data, isPending, reset } = useMutation({
    mutationFn: (de: Omit<PedidoOrden, 'ordenId'>) => {
      const escrito = JSON.stringify(de);
      if (ultima.current.de !== escrito) {
        ultima.current = { de: escrito, id: crypto.randomUUID() };
      }
      return crear({ ...de, ordenId: ultima.current.id });
    },
    networkMode: 'always',
    onSuccess: (r) => {
      if (r.ok) alCrear(r.valor.ordenId);
    },
  });
  if (!pedido) return null;
  return (
    <>
      <Boton
        variante="secundario"
        cargando={isPending}
        onClick={() => {
          mutate(pedido);
        }}
      >
        {isPending ? 'Preparando…' : 'Probar el pago'}
      </Boton>
      {data && !data.ok ? (
        <NoSeCreo
          error={data.error}
          alActualizarPrecios={() => {
            reset();
            alActualizarPrecios();
          }}
          alActualizarSedes={() => {
            reset();
            alActualizarSedes();
          }}
        />
      ) : null}
    </>
  );
}

/** Si el plan quedó viejo, ofrece ponerlo al día. */
function NoSeCreo({
  error,
  alActualizarPrecios,
  alActualizarSedes,
}: {
  readonly error: ErrorPago;
  readonly alActualizarPrecios: () => void;
  readonly alActualizarSedes: () => void;
}) {
  if (error === 'precio-cambio') {
    return (
      <AvisoErrorPago error={error} detalle={PRECIO_CAMBIO_ARMANDO}>
        <Boton variante="secundario" onClick={alActualizarPrecios}>
          Ver los precios de hoy
        </Boton>
      </AvisoErrorPago>
    );
  }
  if (error === 'sedes-distintas') {
    return (
      <AvisoErrorPago error={error} detalle={SEDES_CAMBIARON_ARMANDO}>
        <Boton variante="secundario" onClick={alActualizarSedes}>
          Actualizar mis sedes
        </Boton>
      </AvisoErrorPago>
    );
  }
  return <AvisoErrorPago error={error} />;
}
