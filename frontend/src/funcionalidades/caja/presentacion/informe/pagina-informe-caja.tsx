import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import type { AccesoListo } from '@/funcionalidades/acceso';
import {
  causaDe,
  DemoraInforme,
  type Dias,
  diasPedidos,
  InformeFallido,
  type PeriodoPedido,
  PieInforme,
  SelectorPeriodo,
  SinPermisoDeInformes,
  useNoche,
} from '@/funcionalidades/informes';

import { CajasCerradas, type EnlaceCaja } from './cajas-cerradas';
import { ComoSeLee } from './como-se-lee';
import { ResumenCaja } from './resumen-caja';
import { useActualizarInformeCaja, useResumenCaja } from './use-informe-caja';

export interface PropiedadesInformeCaja {
  readonly sede: AccesoListo['sede'];
  readonly pedido: PeriodoPedido;
  readonly alCambiar: (pedido: PeriodoPedido) => void;
  readonly secciones: ReactNode;
  readonly enlaceInicio: ReactNode;
  readonly enlaceCaja: EnlaceCaja;
}

/** Lo que se recibió y cómo cuadraron las cajas (#110). Lo lee también el contador, que no maneja caja. */
export function PaginaInformeCaja({ enlaceInicio, ...resto }: PropiedadesInformeCaja) {
  if (!resto.sede.permisos.includes('informes.ver')) {
    return <SinPermisoDeInformes enlaceInicio={enlaceInicio} />;
  }
  return <Contenido {...resto} />;
}

function Contenido({
  sede,
  pedido,
  alCambiar,
  secciones,
  enlaceCaja,
}: Omit<PropiedadesInformeCaja, 'enlaceInicio'>) {
  const noche = useNoche();
  const dias = diasPedidos(pedido, noche, 'caja');
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Informe de caja"
        descripcion="Lo que se recibió y cómo cuadró cada caja. Solo suman las que ya se cerraron."
      />
      {secciones}
      <SelectorPeriodo informe="caja" {...{ pedido, noche, alCambiar }} />
      {dias ? (
        <Lectura
          // Con otras fechas vuelve a empezar: las cifras de antes quedarían bajo la fecha equivocada.
          key={`${dias.desde} ${dias.hasta}`}
          {...{ sedeId: sede.sedeId, dias, enlaceCaja }}
        />
      ) : null}
    </>
  );
}

function Lectura({
  sedeId,
  dias,
  enlaceCaja,
}: {
  readonly sedeId: string;
  readonly dias: Dias;
  readonly enlaceCaja: EnlaceCaja;
}) {
  const { data, error, isFetching, dataUpdatedAt, refetch } = useResumenCaja(sedeId, dias);
  const { cargando, actualizar } = useActualizarInformeCaja(sedeId);
  const causa = causaDe(error);
  if (causa && (!data || causa === 'sin-permiso')) {
    return (
      <InformeFallido causa={causa} cargando={isFetching} alReintentar={() => void refetch()} />
    );
  }
  if (!data) {
    return (
      <div className="space-y-3">
        <DemoraInforme />
        <CargandoFichas
          etiqueta="Calculando lo que se recibió…"
          cantidad={4}
          alto="h-40"
          className="gap-4 sm:grid-cols-2 2xl:grid-cols-4"
        />
      </div>
    );
  }
  return (
    <>
      <ResumenCaja informe={data} ahora={dataUpdatedAt} />
      {/* Después de las cifras y no a la vez: el servidor hace un informe por hotel, y se estorbarían. */}
      {data.personas.length > 0 ? <CajasCerradas {...{ sedeId, dias, enlaceCaja }} /> : null}
      <ComoSeLee />
      <PieInforme
        leidoEn={dataUpdatedAt}
        causa={causa}
        cargando={cargando}
        alActualizar={actualizar}
      />
    </>
  );
}
