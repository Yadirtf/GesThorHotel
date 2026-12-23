import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Aviso } from '@/compartido/ui/aviso';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { hoyEnColombia, type MiPlan } from '../dominio/mi-plan';
import { PagoEnProceso } from './aviso-pago-en-proceso';
import { PagoSinPlan } from './aviso-pago-sin-plan';
import type { SedesHotel } from './detalle-contratado';
import { TarjetaMiPlan } from './tarjeta-mi-plan';
import { ERRORES } from './textos-pago';
import { useMiPlan } from './use-mi-plan';

interface Enlaces {
  readonly enlaceInicio: ReactNode;
  readonly enlaceVerPlanes: ReactNode;
  readonly enlacePago: (ordenId: string) => ReactNode;
}
export interface PropiedadesPaginaMiPlan extends Enlaces {
  readonly acceso: AccesoListo;
}

/** Qué plan tiene el hotel y hasta cuándo (#82). Solo del dueño. */
export function PaginaMiPlan({ acceso, ...enlaces }: PropiedadesPaginaMiPlan) {
  if (!acceso.sede.permisos.includes('suscripcion.ver')) return <SoloDueno {...enlaces} />;
  return <Consultado hotel={acceso.acceso.sedes} enlaces={enlaces} />;
}

const SoloDueno = ({ enlaceInicio }: Pick<Enlaces, 'enlaceInicio'>) => (
  <EstadoVacio
    nivel={1}
    icono="tarjeta"
    titulo="Esta sección es del dueño del hotel"
    descripcion="Si necesitas saber qué plan tienen, pregúntale."
    accion={enlaceInicio}
  />
);

function Consultado({ hotel, enlaces }: { readonly hotel: SedesHotel; readonly enlaces: Enlaces }) {
  const { data, isFetching, refetch } = useMiPlan();
  if (data && !data.ok && data.error === 'sin-permiso') return <SoloDueno {...enlaces} />;
  return (
    <>
      <EncabezadoPagina titulo="Mi plan" descripcion="Lo que tienes contratado y hasta cuándo." />
      {!data ? (
        <CargandoFichas etiqueta="Cargando tu plan" cantidad={1} alto="h-72" />
      ) : data.ok ? (
        <Contenido miPlan={data.valor} hotel={hotel} enlaces={enlaces} />
      ) : (
        <Aviso tono="peligro" titulo="No pudimos cargar tu plan">
          <p>
            {data.error === 'sin-conexion'
              ? ERRORES['sin-conexion'].detalle
              : 'Algo salió mal de nuestro lado. Vuelve a intentarlo en un momento.'}
          </p>
          <Boton
            variante="secundario"
            className="mt-3"
            cargando={isFetching}
            onClick={() => void refetch()}
          >
            Reintentar
          </Boton>
        </Aviso>
      )}
    </>
  );
}

function Contenido({
  miPlan: { plan, ordenEnProceso, ultimoPago },
  hotel,
  enlaces,
}: {
  readonly miPlan: MiPlan;
  readonly hotel: SedesHotel;
  readonly enlaces: Enlaces;
}) {
  // Con un pago a medias no se invita a empezar otro.
  const verPlanes = ordenEnProceso ? null : enlaces.enlaceVerPlanes;
  return (
    <>
      {ordenEnProceso ? (
        <PagoEnProceso>{enlaces.enlacePago(ordenEnProceso.ordenId)}</PagoEnProceso>
      ) : ultimoPago ? (
        <PagoSinPlan resultado={ultimoPago.resultado}>
          {enlaces.enlacePago(ultimoPago.ordenId)}
        </PagoSinPlan>
      ) : null}
      {plan ? (
        <TarjetaMiPlan plan={plan} hotel={hotel} hoy={hoyEnColombia()} accion={verPlanes} />
      ) : (
        <EstadoVacio
          icono="tarjeta"
          titulo="Todavía no tienes un plan"
          descripcion={
            ordenEnProceso
              ? 'Cuando se apruebe tu pago, lo verás aquí.'
              : 'Hoy puedes usar habitaciones, precios, reservas, huéspedes y limpieza gratis.'
          }
          accion={verPlanes}
        />
      )}
    </>
  );
}
