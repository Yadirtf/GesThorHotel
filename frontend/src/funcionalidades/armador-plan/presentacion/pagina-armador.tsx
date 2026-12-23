import type { PlanOferta } from '@gesthor/catalogo';
import { useEffect, useState, type ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { cn } from '@/compartido/ui/cn';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Pagina } from '@/compartido/ui/pagina';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { planPorDefecto } from '../dominio/eleccion';
import type { OfertaVigente } from '../dominio/oferta-vigente';
import type { PedidoPlan } from '../dominio/plan-escrito';
import type { SedesHotel } from '../dominio/sedes-del-plan';
import { CamposSedes } from './campos-sedes';
import { ModulosPlan } from './modulos-plan';
import { Desglose, SEDES_ABIERTAS } from './resumen-plan';
import { resumenEscrito, textoFaltaDeSedes, textoFaltan } from './textos-armador';
import { BarraTotal, ID_RESUMEN, TotalAnunciado } from './total-plan';
import { useOferta } from './use-oferta';
import { type PlanEnDireccion, type PlanVivo, usePlan } from './use-plan';

export interface PropiedadesPaginaArmador extends PlanEnDireccion {
  readonly alCambiar: (nuevo: PlanEnDireccion) => void;
  /** Vio los precios, y luego el total de su hotel. Puede avisar más de una vez. */
  readonly alVer: (que: 'precios' | 'total') => void;
  readonly enlaceVolver: ReactNode;
  readonly enlaceLoQueViene: ReactNode;
  readonly enlaceSedes: ReactNode;
  /** Las sedes por las que se pagaría, o null si quien mira no puede pagar. */
  readonly sedes: SedesHotel;
  /**
   * Crear la cuenta o, con la sesión abierta, seguir trabajando. Recibe el plan si ya se puede pagar y, si no, qué
   * falta de las sedes.
   */
  readonly enlaceSeguir: (pedido: PedidoPlan | null, falta: string | null) => ReactNode;
  /** Abre WhatsApp con el plan ya contado; null si aún no hay precio. */
  readonly enlaceWhatsapp: (resumen: string | null) => ReactNode;
}

/** Cuánto pagaría un hotel al mes (#77), con los planes publicados desde la consola (#219) y sin pedir datos. */
export function PaginaArmador(propiedades: PropiedadesPaginaArmador) {
  return (
    <Pagina>
      {propiedades.enlaceVolver}
      <EncabezadoPagina
        antetitulo="Arma tu plan"
        titulo="Mira cuánto pagarías al mes"
        descripcion="Depende de las habitaciones de tu hotel. No pedimos tus datos."
      />
      <ConOferta {...propiedades} />
    </Pagina>
  );
}

function ConOferta(propiedades: PropiedadesPaginaArmador) {
  const { data, isFetching, refetch } = useOferta();
  if (!data) return <CargandoFichas etiqueta="Cargando los precios" />;
  if (!data.ok && data.error !== 'sin-publicar') {
    return (
      <Aviso tono="peligro" titulo="No pudimos cargar los precios">
        <p>
          {data.error === 'sin-conexion'
            ? 'Revisa tu internet y vuelve a intentarlo.'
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
    );
  }
  const elegido = data.ok ? planPorDefecto(data.valor, propiedades.con) : undefined;
  return data.ok && elegido ? (
    <Armador oferta={data.valor} elegido={elegido} {...propiedades} />
  ) : (
    <SinPublicar {...propiedades} />
  );
}

function SinPublicar({ enlaceSeguir, enlaceWhatsapp }: PropiedadesPaginaArmador) {
  return (
    <EstadoVacio
      icono="recibo"
      titulo="Aún no publicamos los precios"
      descripcion="Hoy puedes usar GesThorHotel gratis."
      accion={
        <div className="flex flex-col gap-3">
          {enlaceSeguir(null, null)}
          {enlaceWhatsapp(null)}
        </div>
      }
    />
  );
}

function Armador({
  oferta,
  elegido,
  ...propiedades
}: PropiedadesPaginaArmador & { readonly oferta: OfertaVigente; readonly elegido: PlanOferta }) {
  const { con } = propiedades;
  const vivo = usePlan(oferta, elegido, propiedades.plan, propiedades.sedes, propiedades.alCambiar);
  const conTotal = vivo.cotizacion !== null;
  const { alVer } = propiedades;
  useEffect(() => {
    alVer('precios');
    if (conTotal) alVer('total');
  }, [alVer, conTotal]);
  // Se mira una vez, al llegar: el enlace pudo guardarse hace meses.
  const [yaNoEsta] = useState(con !== undefined && con !== elegido.planId);
  return (
    <>
      {yaNoEsta ? (
        <Aviso tono="info" titulo="El plan de ese enlace hoy no se puede elegir">
          Te mostramos {elegido.nombre}. Puedes elegir otro.
        </Aviso>
      ) : null}
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Tarjeta aria-label="Tu hotel y tu plan" className="flex flex-col gap-10">
          <SeccionFormulario
            numero={1}
            titulo="Tu hotel"
            descripcion="El precio depende de las habitaciones de cada sede."
          >
            <CamposSedes vivo={vivo} enlaceSedes={propiedades.enlaceSedes} />
          </SeccionFormulario>
          <SeccionFormulario numero={2} titulo="Tu plan">
            <ModulosPlan vivo={vivo} enlaceLoQueViene={propiedades.enlaceLoQueViene} />
          </SeccionFormulario>
          {vivo.cotizacion || vivo.plan.length > 1 ? <BarraTotal vivo={vivo} /> : null}
        </Tarjeta>
        <Resumen vivo={vivo} {...propiedades} />
      </div>
      <TotalAnunciado cotizacion={vivo.cotizacion} />
    </>
  );
}

function Resumen({
  vivo,
  enlaceSeguir,
  enlaceWhatsapp,
}: Pick<PropiedadesPaginaArmador, 'enlaceSeguir' | 'enlaceWhatsapp'> & {
  readonly vivo: PlanVivo;
}) {
  const { oferta, elegido, plan, cotizacion, faltan } = vivo;
  return (
    <Tarjeta
      id={ID_RESUMEN}
      tabIndex={-1}
      aria-labelledby={`${ID_RESUMEN}-titulo`}
      className={cn(
        'scroll-mt-24 space-y-5',
        plan.length <= SEDES_ABIERTAS && 'lg:sticky lg:top-24',
      )}
    >
      <h2 id={`${ID_RESUMEN}-titulo`} className="font-titulo text-subtitulo font-semibold">
        Cuánto pagarías
      </h2>
      {cotizacion ? (
        <Desglose cotizacion={cotizacion} elegido={elegido} nombres={vivo.nombres} />
      ) : (
        <p className="text-texto-suave">{textoFaltan(faltan, plan.length, vivo.nombres)}</p>
      )}
      <p className="text-detalle text-texto-suave">
        {oferta.catalogo.ivaConfirmado ? '' : 'El IVA está por confirmar. '}
        Hoy no se cobra nada.
      </p>
      <div className="flex flex-col gap-3">
        {enlaceSeguir(vivo.pedido, vivo.sinSedes && textoFaltaDeSedes(vivo.sinSedes))}
        {enlaceWhatsapp(cotizacion ? resumenEscrito(cotizacion, elegido) : null)}
      </div>
    </Tarjeta>
  );
}
