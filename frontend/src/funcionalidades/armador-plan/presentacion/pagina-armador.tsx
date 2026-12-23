import type { Oferta, PlanOferta } from '@gesthor/catalogo';
import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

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
import { CamposSedes } from './campos-sedes';
import { useLectorOferta } from './contexto-armador';
import { ModulosPlan } from './modulos-plan';
import { Desglose, SEDES_ABIERTAS } from './resumen-plan';
import { resumenEscrito, textoFaltan } from './textos-armador';
import { BarraTotal, ID_RESUMEN, TotalAnunciado } from './total-plan';
import { type PlanEnDireccion, type PlanVivo, usePlan } from './use-plan';

export interface PropiedadesPaginaArmador extends PlanEnDireccion {
  readonly alCambiar: (nuevo: PlanEnDireccion) => void;
  readonly enlaceVolver: ReactNode;
  readonly enlaceLoQueViene: ReactNode;
  /** Crear la cuenta o, con la sesión abierta, seguir trabajando. */
  readonly enlaceSeguir: ReactNode;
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
  const lector = useLectorOferta();
  // No se vuelve a pedir con la pantalla abierta: el precio no cambia mientras alguien lo está mirando.
  const { data, isFetching, refetch } = useQuery({
    queryKey: ['armador-plan', 'oferta'],
    queryFn: lector.vigente,
    gcTime: 0,
    staleTime: Infinity,
  });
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
          {enlaceSeguir}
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
}: PropiedadesPaginaArmador & { readonly oferta: Oferta; readonly elegido: PlanOferta }) {
  const { con } = propiedades;
  const vivo = usePlan(oferta, elegido, propiedades.plan, propiedades.alCambiar);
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
            <CamposSedes vivo={vivo} />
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
  vivo: { oferta, elegido, plan, cotizacion, faltan },
  enlaceSeguir,
  enlaceWhatsapp,
}: Pick<PropiedadesPaginaArmador, 'enlaceSeguir' | 'enlaceWhatsapp'> & {
  readonly vivo: PlanVivo;
}) {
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
        <Desglose cotizacion={cotizacion} elegido={elegido} />
      ) : (
        <p className="text-texto-suave">{textoFaltan(faltan, plan.length)}</p>
      )}
      <p className="text-detalle text-texto-suave">
        {oferta.catalogo.ivaConfirmado ? '' : 'El IVA está por confirmar. '}
        Hoy no se cobra nada.
      </p>
      <div className="flex flex-col gap-3">
        {enlaceSeguir}
        {enlaceWhatsapp(cotizacion ? resumenEscrito(cotizacion, elegido) : null)}
      </div>
    </Tarjeta>
  );
}
