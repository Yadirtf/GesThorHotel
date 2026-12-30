import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import type { AccesoListo } from '@/funcionalidades/acceso';
import {
  causaDe,
  DemoraInforme,
  InformeFallido,
  PieInforme,
  SinPermisoDeInformes,
} from '@/funcionalidades/informes';

import type { DetalleDeCaja } from '../../dominio/informe';
import { ArqueoMedios } from '../arqueo-medios';
import { nombreDe, textoCuando } from '../textos-caja';
import { RecaudoMedios } from './recaudo-medios';
import { Seccion } from './seccion';
import { Anulaciones, Devoluciones } from './sucesos-caja';
import { useDetalleCaja } from './use-informe-caja';

/** Una caja ya cerrada: cómo cuadró, lo que se movió y lo que se devolvió o anuló (#110). */
export function PaginaCajaDelInforme({
  sede,
  turnoId,
  enlaceVolver,
  enlaceInicio,
}: {
  readonly sede: AccesoListo['sede'];
  readonly turnoId: string;
  readonly enlaceVolver: ReactNode;
  readonly enlaceInicio: ReactNode;
}) {
  if (!sede.permisos.includes('informes.ver')) {
    return <SinPermisoDeInformes enlaceInicio={enlaceInicio} />;
  }
  return (
    <>
      {enlaceVolver}
      <Lectura sede={sede} turnoId={turnoId} />
    </>
  );
}

function Lectura({
  sede,
  turnoId,
}: {
  readonly sede: AccesoListo['sede'];
  readonly turnoId: string;
}) {
  const { data, error, isFetching, dataUpdatedAt, refetch } = useDetalleCaja(sede.sedeId, turnoId);
  const causa = causaDe(error);
  const leer = () => void refetch();
  if (causa === 'no-encontrado') {
    return (
      <EstadoVacio
        nivel={1}
        icono="caja"
        titulo="No encontramos esta caja en los informes"
        descripcion="Puede seguir abierta o ser de otra sede."
      />
    );
  }
  const sinDatos = !data || causa === 'sin-permiso';
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo={sinDatos ? 'Caja' : `Caja de ${nombreDe(data.turno)}`}
        {...(sinDatos ? {} : { descripcion: cuando(data, dataUpdatedAt) })}
      />
      {!sinDatos ? (
        <>
          <Detalle detalle={data} ahora={dataUpdatedAt} />
          <PieInforme
            {...{ causa, leidoEn: dataUpdatedAt, cargando: isFetching, alActualizar: leer }}
          />
        </>
      ) : causa ? (
        <InformeFallido causa={causa} cargando={isFetching} alReintentar={leer} />
      ) : (
        <div className="space-y-3">
          <DemoraInforme />
          <CargandoFichas etiqueta="Cargando la caja…" alto="h-48" />
        </div>
      )}
    </>
  );
}

const cuando = ({ turno }: DetalleDeCaja, ahora: number): string =>
  `Abierta ${textoCuando(turno.abiertaEn, ahora)} Cerrada ${textoCuando(turno.cierre.cerradaEn, ahora)}`;

function Detalle({ detalle, ahora }: { readonly detalle: DetalleDeCaja; readonly ahora: number }) {
  const { turno, medios } = detalle;
  const { arqueo, cerradaPor } = turno.cierre;
  return (
    <>
      <Seccion
        id="titulo-cuadre"
        titulo="Cómo cuadró"
        descripcion="Lo que se contó al cerrar. El efectivo incluye la base."
      >
        <Tarjeta className="space-y-4">
          <ArqueoMedios arqueo={arqueo} />
          <p className="text-texto-suave">
            Empezó con {textoDinero(turno.base)} en efectivo.
            {cerradaPor ? ` La cerró ${cerradaPor.nombre ?? 'otra persona'}.` : ''}
          </p>
        </Tarjeta>
      </Seccion>
      <Seccion
        id="titulo-movido"
        titulo="Lo que quedó por forma de pago"
        descripcion="Lo recibido menos lo devuelto y lo anulado, sin la base."
      >
        <RecaudoMedios medios={medios} sinConteo />
      </Seccion>
      <Devoluciones
        devoluciones={detalle.devoluciones}
        hayMas={detalle.hayMasDevoluciones}
        ahora={ahora}
      />
      <Anulaciones
        anulaciones={detalle.anulaciones}
        hayMas={detalle.hayMasAnulaciones}
        ahora={ahora}
      />
    </>
  );
}
