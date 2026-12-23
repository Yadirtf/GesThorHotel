import { useMutation } from '@tanstack/react-query';
import { useRef } from 'react';

import { Boton } from '@/compartido/ui/boton';

import type { PedidoOrden } from '../aplicacion/puertos/servicio-pago';
import { AvisoErrorPago } from './aviso-error-pago';
import { useServicioPago } from './contexto-pago';
import { PRECIO_CAMBIO_ARMANDO } from './textos-pago';

/** Guarda el plan armado como orden, con el precio que calcula el servidor, y lleva a pagarla (#75). */
export function BotonPagarPlan({
  pedido,
  alCrear,
  alActualizarPrecios,
}: {
  /** null: al plan todavía le falta algo. */
  readonly pedido: Omit<PedidoOrden, 'ordenId'> | null;
  readonly alCrear: (ordenId: string) => void;
  readonly alActualizarPrecios: () => void;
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
        data.error === 'precio-cambio' ? (
          <AvisoErrorPago error={data.error} detalle={PRECIO_CAMBIO_ARMANDO}>
            <Boton
              variante="secundario"
              onClick={() => {
                reset();
                alActualizarPrecios();
              }}
            >
              Ver los precios de hoy
            </Boton>
          </AvisoErrorPago>
        ) : (
          <AvisoErrorPago error={data.error} />
        )
      ) : null}
    </>
  );
}
