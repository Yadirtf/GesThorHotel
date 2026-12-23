import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

import { type ErrorPago, esPasajero, type Orden, type Situacion } from '../dominio/orden';
import { AvisoErrorPago } from './aviso-error-pago';
import { ConfirmandoPago } from './confirmando-pago';
import { encabezadoDe } from './encabezados-pago';
import { ResumenOrden } from './resumen-orden';
import { type OrdenViva, useOrden } from './use-orden';

export interface PropiedadesPaginaPago {
  readonly ordenId: string;
  /** La que agrega la pasarela al volver. Solo dice qué mirar: el estado lo da el servidor. */
  readonly transaccion: string | undefined;
  /** Con el plan de la orden, para no escribirlo otra vez. `principal`: no hay nada más que hacer aquí. */
  readonly enlaceArmador: (orden: Orden | null, principal: boolean) => ReactNode;
  readonly enlaceInicio: ReactNode;
  readonly enlaceWhatsapp: ReactNode;
  /** La misma orden, sin la transacción de la dirección: para quien volvió sin terminar de pagar. */
  readonly enlaceOtraVez: ReactNode;
}

/** Una orden del plan: revisarla, pagarla y ver cómo quedó (#75). */
export function PaginaPago({ ordenId, transaccion, ...enlaces }: PropiedadesPaginaPago) {
  const vivo = useOrden(ordenId, transaccion);
  const { respuesta, situacion } = vivo;
  if (!respuesta) return <CargandoFichas etiqueta="Cargando tu orden" />;
  if (!respuesta.ok) return <NoAbre error={respuesta.error} vivo={vivo} enlaces={enlaces} />;
  return (
    <OrdenAbierta
      orden={respuesta.valor}
      vista={situacion ?? 'por-pagar'}
      vivo={vivo}
      enlaces={enlaces}
    />
  );
}

type Enlaces = Omit<PropiedadesPaginaPago, 'ordenId' | 'transaccion'>;

function NoAbre({
  error,
  vivo,
  enlaces,
}: {
  readonly error: ErrorPago;
  readonly vivo: OrdenViva;
  readonly enlaces: Enlaces;
}) {
  return (
    <>
      <EncabezadoPagina titulo="Tu plan" />
      <AvisoErrorPago error={error}>
        {esPasajero(error) ? (
          <Boton variante="secundario" cargando={vivo.consultando} onClick={vivo.revisar}>
            Reintentar
          </Boton>
        ) : error === 'no-existe' ? (
          enlaces.enlaceArmador(null, true)
        ) : error === 'cerrado' ? (
          enlaces.enlaceWhatsapp
        ) : (
          enlaces.enlaceInicio
        )}
      </AvisoErrorPago>
    </>
  );
}

function OrdenAbierta({
  orden,
  vista,
  vivo,
  enlaces,
}: {
  readonly orden: Orden;
  readonly vista: Situacion;
  readonly vivo: OrdenViva;
  readonly enlaces: Enlaces;
}) {
  const encabezado = encabezadoDe(vista, vivo.tarda, orden.pago);
  return (
    <>
      <EncabezadoPagina antetitulo="Tu plan" {...encabezado} />
      <InsigniaEstado tono="advertencia">Pago de prueba: no mueve dinero real</InsigniaEstado>
      <p role="status" className="sr-only">
        {encabezado.titulo}
      </p>
      <ResumenOrden orden={orden} />
      {vista === 'por-pagar' || vista === 'rechazado' ? (
        <Pagar orden={orden} vivo={vivo} enlaces={enlaces} />
      ) : null}
      {vista === 'confirmando' ? (
        <ConfirmandoPago
          vivo={vivo}
          sinPago={orden.pago?.estado === 'creado'}
          enlaceOtraVez={enlaces.enlaceOtraVez}
        />
      ) : null}
      {vista === 'pagada' ? (
        <Aviso tono="exito" titulo={`Recibimos ${textoDinero(orden.total)}`}>
          <p className="break-all">
            Referencia: <span className="select-all">{orden.pago?.referencia}</span>
          </p>
        </Aviso>
      ) : null}
      {vista === 'pagada' || vista === 'confirmando' ? enlaces.enlaceInicio : null}
      {vista === 'devuelta' ? enlaces.enlaceArmador(orden, true) : null}
    </>
  );
}

function Pagar({
  orden,
  vivo: { pagar, saliendo, errorAlPagar },
  enlaces,
}: {
  readonly orden: Orden;
  readonly vivo: OrdenViva;
  readonly enlaces: Enlaces;
}) {
  const sinSalida = errorAlPagar === 'precio-cambio' || errorAlPagar === 'cerrado';
  return (
    <div className="flex flex-col items-start gap-3">
      {errorAlPagar ? <AvisoErrorPago error={errorAlPagar} /> : null}
      {errorAlPagar === 'cerrado' ? enlaces.enlaceWhatsapp : null}
      {sinSalida ? null : (
        <Boton cargando={saliendo} onClick={pagar} className="w-full sm:w-auto">
          {saliendo ? 'Abriendo Wompi…' : `Pagar ${textoDinero(orden.total)}`}
        </Boton>
      )}
      {enlaces.enlaceArmador(orden, errorAlPagar === 'precio-cambio')}
    </div>
  );
}
