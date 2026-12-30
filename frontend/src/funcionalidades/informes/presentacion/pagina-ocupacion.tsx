import { type ReactNode, useRef } from 'react';

import type { Fecha } from '@gesthor/dominio';

import { textoDia } from '@/compartido/dominio/textos-tiempo';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { type Dias, diasPedidos, mesDe, type PeriodoPedido } from '../dominio/periodo';
import { InformeFallido, PieInforme, SinPermisoDeInformes } from './avisos-informe';
import { CalculandoOcupacion } from './calculando-ocupacion';
import { ComoSeCalcula } from './como-se-calcula';
import { useServicioInformes } from './contexto-informes';
import { DiaPorDia } from './dia-por-dia';
import { type EnlacesOcupacion, OcupacionVacia, queFalta } from './ocupacion-vacia';
import { ResumenOcupacion } from './resumen-ocupacion';
import { SelectorPeriodo } from './selector-periodo';
import { causaDe, useInforme } from './use-informe';
import { useNoche } from './use-noche';

export interface PropiedadesPaginaOcupacion {
  readonly sede: AccesoListo['sede'];
  readonly pedido: PeriodoPedido;
  readonly alCambiar: (pedido: PeriodoPedido) => void;
  /** Un mes desde la lista del año: se puede volver con Atrás. */
  readonly alEntrar: (pedido: PeriodoPedido) => void;
  readonly enlaceInicio: ReactNode;
  /** Para pasar al otro informe. */
  readonly secciones: ReactNode;
  readonly enlaces: EnlacesOcupacion;
}

/** Cuánto se llenó el hotel y a qué precio (#110). */
export function PaginaOcupacion({ enlaceInicio, ...resto }: PropiedadesPaginaOcupacion) {
  if (!resto.sede.permisos.includes('informes.ver')) {
    return <SinPermisoDeInformes enlaceInicio={enlaceInicio} />;
  }
  return <Contenido {...resto} />;
}

function Contenido({
  sede,
  pedido,
  alCambiar,
  alEntrar,
  secciones,
  enlaces,
}: Omit<PropiedadesPaginaOcupacion, 'enlaceInicio'>) {
  const selector = useRef<HTMLDivElement>(null);
  const noche = useNoche();
  const dias = diasPedidos(pedido, noche, 'ocupacion');
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Ocupación e ingresos"
        descripcion="Cuánto se llenó el hotel y a qué precio. Es lo vendido, con impuestos y sin consumos; no lo cobrado."
      />
      {secciones}
      <SelectorPeriodo informe="ocupacion" {...{ pedido, noche, alCambiar }} ref={selector} />
      {dias ? (
        <Lectura
          // Con otras fechas vuelve a empezar: las cifras de antes quedarían bajo la fecha equivocada.
          // Al cambiar el día también: lo que era «por venir» ya pasó.
          key={`${dias.desde} ${dias.hasta} ${noche}`}
          {...{ sedeId: sede.sedeId, dias, noche, alCambiar, enlaces }}
          alVerMes={(dia) => {
            alEntrar({ periodo: 'elegir', ...mesDe(dia) });
            // El botón desaparece con la lista: se sigue desde las fechas, que dicen qué cambió.
            selector.current?.focus();
          }}
          esEsteMes={pedido.periodo === undefined}
        />
      ) : null}
    </>
  );
}

interface PropiedadesLectura {
  readonly sedeId: string;
  readonly dias: Dias;
  readonly noche: Fecha;
  readonly esEsteMes: boolean;
  readonly alCambiar: (pedido: PeriodoPedido) => void;
  readonly alVerMes: (dia: Fecha) => void;
  readonly enlaces: EnlacesOcupacion;
}

function Lectura({
  sedeId,
  dias,
  noche,
  esEsteMes,
  alCambiar,
  alVerMes,
  enlaces,
}: PropiedadesLectura) {
  const servicio = useServicioInformes();
  const { data, error, isFetching, dataUpdatedAt, refetch } = useInforme(
    [sedeId, 'ocupacion', dias.desde, dias.hasta, noche],
    () => servicio.ocupacion(dias),
  );
  const causa = causaDe(error);
  const leer = () => void refetch();
  if (causa && (!data || causa === 'sin-permiso')) {
    return <InformeFallido causa={causa} cargando={isFetching} alReintentar={leer} />;
  }
  if (!data) return <CalculandoOcupacion />;
  const falta = queFalta(data);
  if (falta) {
    return (
      <OcupacionVacia
        {...{ falta, enlaces, esEsteMes }}
        alVerEsteMes={() => {
          alCambiar({});
        }}
      />
    );
  }
  const conDatos = data.dias.find((d) => d.estado !== 'sin-datos');
  return (
    <>
      {conDatos && conDatos !== data.dias[0] ? (
        <p className="text-texto-suave">
          No hay datos antes del {textoDia(conDatos.fecha, noche)}.
        </p>
      ) : null}
      <ResumenOcupacion informe={data} noche={noche} />
      <DiaPorDia dias={data.dias} noche={noche} alVerMes={alVerMes} />
      <ComoSeCalcula />
      <PieInforme leidoEn={dataUpdatedAt} causa={causa} cargando={isFetching} alActualizar={leer} />
    </>
  );
}
