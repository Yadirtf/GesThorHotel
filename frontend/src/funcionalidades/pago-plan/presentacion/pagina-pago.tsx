import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

import { hoyEnColombia } from '../dominio/mi-plan';
import { type ErrorPago, esPasajero, type Orden, type Situacion } from '../dominio/orden';
import { AvisoErrorPago } from './aviso-error-pago';
import { ComoQuedo, type EnlacesFinales } from './como-quedo';
import { ConfirmandoPago } from './confirmando-pago';
import type { SedesHotel } from './detalle-contratado';
import { encabezadoDe, YA_TIENE_PLAN } from './encabezados-pago';
import { ResumenOrden } from './resumen-orden';
import { type OrdenViva, useOrden } from './use-orden';

export interface PropiedadesPaginaPago extends EnlacesFinales {
  readonly ordenId: string;
  /** La que agrega la pasarela al volver. Solo dice qué mirar: el estado lo da el servidor. */
  readonly transaccion: string | undefined;
  readonly hotel: SedesHotel;
  /** Con el plan de la orden, para no escribirlo otra vez. `principal`: no hay nada más que hacer aquí. */
  readonly enlaceArmador: (orden: Orden | null, principal: boolean) => ReactNode;
  readonly enlaceWhatsapp: ReactNode;
  /** La misma orden, sin la transacción de la dirección: para quien volvió sin terminar de pagar. */
  readonly enlaceOtraVez: ReactNode;
}

/** Una orden del plan: revisarla, pagarla y ver cómo quedó (#75). */
export function PaginaPago({ ordenId, transaccion, hotel, ...enlaces }: PropiedadesPaginaPago) {
  const vivo = useOrden(ordenId, transaccion);
  const { respuesta, situacion } = vivo;
  if (!respuesta) return <CargandoFichas etiqueta="Cargando tu orden" />;
  if (!respuesta.ok) return <NoAbre error={respuesta.error} vivo={vivo} enlaces={enlaces} />;
  return (
    <OrdenAbierta
      orden={respuesta.valor}
      vista={situacion ?? 'por-pagar'}
      vivo={vivo}
      hotel={hotel}
      enlaces={enlaces}
    />
  );
}

type Enlaces = Omit<PropiedadesPaginaPago, 'ordenId' | 'transaccion' | 'hotel'>;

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
          enlaces.enlaceInicio(false)
        )}
      </AvisoErrorPago>
    </>
  );
}

function OrdenAbierta({
  orden,
  vista,
  vivo,
  hotel,
  enlaces,
}: {
  readonly orden: Orden;
  readonly vista: Situacion;
  readonly vivo: OrdenViva;
  readonly hotel: SedesHotel;
  readonly enlaces: Enlaces;
}) {
  const hoy = hoyEnColombia();
  const encabezado =
    vivo.errorAlPagar === 'plan-vigente'
      ? YA_TIENE_PLAN
      : encabezadoDe(vista, orden, { tarda: vivo.tarda, hoy });
  return (
    <>
      <EncabezadoPagina antetitulo="Tu plan" {...encabezado} />
      {orden.modo === 'prueba' ? (
        <InsigniaEstado tono="advertencia">Pago de prueba: no mueve dinero real</InsigniaEstado>
      ) : null}
      <p role="status" className="sr-only">
        {encabezado.titulo}
      </p>
      <ResumenOrden orden={orden} hotel={hotel} />
      {vivo.errorAlPagar === 'plan-vigente' ? (
        <ConPlanActivo enlaces={enlaces} />
      ) : vista === 'por-pagar' || vista === 'rechazado' ? (
        <Pagar orden={orden} vivo={vivo} enlaces={enlaces} />
      ) : null}
      {vista === 'confirmando' ? (
        <ConfirmandoPago
          vivo={vivo}
          sinPago={orden.pago?.estado === 'creado'}
          enlaceOtraVez={enlaces.enlaceOtraVez}
        />
      ) : null}
      {vista === 'confirmando' ? enlaces.enlaceMiPlan(false) : null}
      {vista === 'activa' || vista === 'pagada' || vista === 'devuelta' ? (
        <ComoQuedo orden={orden} vista={vista} hoy={hoy} enlaces={enlaces} />
      ) : null}
    </>
  );
}

const ConPlanActivo = ({ enlaces }: { readonly enlaces: Enlaces }) => (
  <div className="flex flex-col items-start gap-3">
    {enlaces.enlaceMiPlan(true)}
    <p>¿Necesitas cambiarlo antes?</p>
    {enlaces.enlaceWhatsapp}
  </div>
);

function Pagar({
  orden,
  vivo: { pagar, saliendo, errorAlPagar },
  enlaces,
}: {
  readonly orden: Orden;
  readonly vivo: OrdenViva;
  readonly enlaces: Enlaces;
}) {
  const rearmar = errorAlPagar === 'precio-cambio' || errorAlPagar === 'sedes-distintas';
  const sinSalida = rearmar || errorAlPagar === 'cerrado';
  return (
    <div className="flex flex-col items-start gap-3">
      {orden.motivoRechazo && orden.pago?.estado === 'rechazado' ? (
        <Aviso tono="peligro" titulo="Esto respondió Wompi" className="w-full">
          <p className="break-words">{orden.motivoRechazo}</p>
        </Aviso>
      ) : null}
      {errorAlPagar ? <AvisoErrorPago error={errorAlPagar} /> : null}
      {errorAlPagar === 'cerrado' ? enlaces.enlaceWhatsapp : null}
      {errorAlPagar === 'en-proceso' ? enlaces.enlaceMiPlan(false) : null}
      {sinSalida ? null : (
        <Boton cargando={saliendo} onClick={pagar} className="w-full sm:w-auto">
          {saliendo ? 'Abriendo Wompi…' : `Pagar ${textoDinero(orden.total)}`}
        </Boton>
      )}
      {enlaces.enlaceArmador(orden, rearmar)}
    </div>
  );
}
