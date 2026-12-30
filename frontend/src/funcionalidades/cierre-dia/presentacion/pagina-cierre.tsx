import { type ReactNode, useEffect } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import type { AccesoListo } from '@/funcionalidades/acceso';
import { hoyEnElHotel, useNoLlego } from '@/funcionalidades/reservas';

import type { Cierre } from '../dominio/cierre';
import { AvisosCierre, NoCargo, SinActualizar } from './avisos-cierre';
import { BarraCerrar } from './barra-cerrar';
import { DialogoCerrar } from './dialogo-cerrar';
import { type PropiedadesSecciones, Secciones } from './secciones';
import { Situacion } from './situacion';
import { descripcionDe, verboCerrar } from './textos-cierre';
import { useCerrar } from './use-cerrar';
import { causaDe, useCierre, useReleerCierre, yaNoPuede } from './use-cierre';
import { useMarcas, useOlvidarMarcas } from './use-marcas';

export interface PropiedadesPaginaCierre extends Pick<
  PropiedadesSecciones,
  'enlaceSiLlego' | 'enlaceCuenta' | 'enlaceCaja'
> {
  readonly sede: AccesoListo['sede'];
  readonly enlaceInicio: ReactNode;
  /** Hay marcas y todavía no se ha cerrado: se perderían al salir de la sesión o recargar. */
  readonly alPendiente: (pendiente: boolean) => void;
}

/** Revisar lo que quedó sin resolver y cerrar los días que terminaron (#109). */
export function PaginaCierre(propiedades: PropiedadesPaginaCierre) {
  if (!propiedades.sede.permisos.includes('reservas.gestionar')) {
    return (
      <EstadoVacio
        nivel={1}
        icono="luna"
        titulo="El día lo cierra recepción"
        descripcion="Si necesitas cerrarlo, pídele al dueño que revise tu rol."
        accion={propiedades.enlaceInicio}
      />
    );
  }
  return <ConCierre {...propiedades} />;
}

/** Los datos, las marcas y lo que se manda. */
function usePantalla({ sede: { sedeId }, alPendiente }: PropiedadesPaginaCierre) {
  const hoy = hoyEnElHotel();
  const olvidar = useOlvidarMarcas(sedeId);
  const releer = useReleerCierre(sedeId);
  const cerrar = useCerrar(sedeId, olvidar, releer);
  const mandado = cerrar.enviando || cerrar.enDuda;
  const consulta = useCierre(sedeId, cerrar.pregunta !== null || mandado);
  const marcas = useMarcas(sedeId, consulta.data, mandado);
  const noLlego = useNoLlego({ sedeId, hoy, alCambiar: releer });
  const hayMarcas = marcas.siguen.length > 0;
  useEffect(() => {
    alPendiente(hayMarcas);
  }, [hayMarcas, alPendiente]);
  const volvio = marcas.veniaCon && hayMarcas && !mandado && !cerrar.hecho && !cerrar.error;
  return { hoy, consulta, marcas, volvio, cerrar, releer, noLlego };
}
type Pantalla = ReturnType<typeof usePantalla>;

function ConCierre(propiedades: PropiedadesPaginaCierre) {
  const pantalla = usePantalla(propiedades);
  const { consulta, hoy, cerrar, releer } = pantalla;
  const { data, error, isFetching } = consulta;
  const causa = causaDe(error);
  const cierre = yaNoPuede(causa) ? undefined : data;
  return (
    <>
      <EncabezadoPagina
        antetitulo={propiedades.sede.nombre}
        titulo={
          cierre
            ? cierre.porCerrar
              ? verboCerrar(cierre.porCerrar)
              : 'Cierre del día'
            : 'Cierre del día'
        }
        descripcion={
          cierre ? descripcionDe(cierre, hoy) : 'Revisa lo que quedó sin resolver antes de cerrar.'
        }
      />
      {!cierre && !causa ? <CargandoFichas etiqueta="Cargando el cierre del día" /> : null}
      {!cierre && causa ? (
        <NoCargo {...{ causa }} cargando={isFetching} reintentar={releer} />
      ) : null}
      {cierre ? (
        <>
          <AvisosCierre {...{ cerrar, hoy }} {...pantalla.marcas} />
          {causa ? <SinActualizar cargando={isFetching} actualizar={releer} /> : null}
          <PorCerrar {...propiedades} {...{ cierre, pantalla }} />
        </>
      ) : null}
    </>
  );
}

function PorCerrar({
  cierre,
  pantalla: { hoy, marcas, volvio, cerrar, noLlego },
  enlaceSiLlego,
  enlaceCuenta,
  enlaceCaja,
  enlaceInicio,
}: PropiedadesPaginaCierre & { readonly cierre: Cierre; readonly pantalla: Pantalla }) {
  const { porCerrar } = cierre;
  return (
    <>
      {noLlego.avisos}
      <Situacion {...{ cierre, hoy, volvio, enlaceInicio }} recienCerrado={cerrar.hecho !== null} />
      <Secciones
        {...{ cierre, hoy, enlaceSiLlego, enlaceCuenta, enlaceCaja }}
        marcadas={porCerrar && new Set(marcas.siguen.map((m) => m.reservaId))}
        bloqueada={cerrar.enDuda || cerrar.enviando}
        alMarcar={marcas.marcar}
        alMarcarUna={noLlego.pedir}
        buscando={noLlego.buscando}
      />
      <BarraCerrar {...{ cierre, cerrar }} marcas={marcas.siguen} />
      {cerrar.pregunta ? (
        <DialogoCerrar pregunta={cerrar.pregunta} {...{ cierre, hoy, cerrar }} />
      ) : null}
      {noLlego.pregunta}
    </>
  );
}
