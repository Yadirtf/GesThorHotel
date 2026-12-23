import { CATALOGO_VIGENTE as CATALOGO, type Cotizacion } from '@gesthor/catalogo';
import { useEffect, useState, type ReactNode } from 'react';

import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { cn } from '@/compartido/ui/cn';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Pagina } from '@/compartido/ui/pagina';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { CamposSedes } from './campos-sedes';
import { ModulosPlan } from './modulos-plan';
import { Desglose, SEDES_ABIERTAS } from './resumen-plan';
import { resumenEscrito, textoFaltan } from './textos-armador';
import { type PlanVivo, usePlan } from './use-plan';

export interface PropiedadesPaginaArmador {
  /** El plan que venía en la dirección. */
  readonly plan: string | undefined;
  readonly alCambiar: (plan?: string) => void;
  readonly enlaceVolver: ReactNode;
  readonly enlaceLoQueViene: ReactNode;
  /** Crear la cuenta o, con la sesión abierta, seguir trabajando. */
  readonly enlaceSeguir: ReactNode;
  /** Abre WhatsApp con el plan ya contado; null si aún no hay precio. */
  readonly enlaceWhatsapp: (resumen: string | null) => ReactNode;
}

const ID_RESUMEN = 'tu-plan';
const PAUSA_MS = 600;
const PRECIO_POR_CONFIRMAR = CATALOGO.provisional || !CATALOGO.ivaConfirmado;

/** Cuánto pagaría un hotel al mes (#77): dos preguntas y el precio siempre a la vista, sin pedir datos. */
export function PaginaArmador(propiedades: PropiedadesPaginaArmador) {
  const vivo = usePlan(propiedades.plan, propiedades.alCambiar);
  return (
    <Pagina>
      {propiedades.enlaceVolver}
      <EncabezadoPagina
        antetitulo="Arma tu plan"
        titulo="Mira cuánto pagarías al mes"
        descripcion="Dinos cuántas habitaciones tienes. No pedimos tus datos."
      />
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <Tarjeta aria-label="Tu hotel y lo que incluye" className="flex flex-col gap-10">
          <SeccionFormulario
            numero={1}
            titulo="Tu hotel"
            descripcion="El precio depende de las habitaciones de cada sede."
          >
            <CamposSedes vivo={vivo} />
          </SeccionFormulario>
          <SeccionFormulario numero={2} titulo="Qué incluye">
            <ModulosPlan vivo={vivo} enlaceLoQueViene={propiedades.enlaceLoQueViene} />
          </SeccionFormulario>
          {vivo.cotizacion || vivo.plan.length > 1 ? <BarraTotal vivo={vivo} /> : null}
        </Tarjeta>
        <Resumen vivo={vivo} {...propiedades} />
      </div>
      <TotalAnunciado cotizacion={vivo.cotizacion} />
    </Pagina>
  );
}

/** En el celular el resumen queda abajo: el total acompaña las preguntas hasta llegar a él. */
function BarraTotal({ vivo: { plan, cotizacion, faltan } }: { readonly vivo: PlanVivo }) {
  return (
    <BarraAcciones
      fija
      className="lg:hidden"
      estado={
        cotizacion ? (
          <>
            <span className="block text-cuerpo font-semibold text-texto tabular-nums">
              {textoDinero(cotizacion.total)} al mes
            </span>
            {PRECIO_POR_CONFIRMAR ? 'Precio de referencia, con IVA' : 'Con IVA'}
          </>
        ) : (
          textoFaltan(faltan, plan.length)
        )
      }
    >
      <a
        href={`#${ID_RESUMEN}`}
        className="inline-flex min-h-11 items-center font-semibold text-primario underline underline-offset-4"
      >
        Ver detalle
      </a>
    </BarraAcciones>
  );
}

function Resumen({
  vivo: { plan, cotizacion, faltan },
  enlaceSeguir,
  enlaceWhatsapp,
}: PropiedadesPaginaArmador & { readonly vivo: PlanVivo }) {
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
        Tu plan
      </h2>
      {cotizacion ? (
        <Desglose cotizacion={cotizacion} />
      ) : (
        <p className="text-texto-suave">{textoFaltan(faltan, plan.length)}</p>
      )}
      <p className="text-detalle text-texto-suave">
        {PRECIO_POR_CONFIRMAR
          ? 'Precio de referencia. Los valores y el IVA están por confirmar. Hoy no se cobra nada.'
          : 'Calculado con lo que escribiste. El cobro usará las habitaciones activas de tu hotel.'}
      </p>
      <div className="flex flex-col gap-3">
        {enlaceSeguir}
        {enlaceWhatsapp(cotizacion ? resumenEscrito(cotizacion) : null)}
      </div>
    </Tarjeta>
  );
}

/** El lector de pantalla oye el total cuando se deja de escribir, no con cada cifra. */
function TotalAnunciado({ cotizacion }: { readonly cotizacion: Cotizacion | null }) {
  const texto = cotizacion ? `Total: ${textoDinero(cotizacion.total)} al mes.` : '';
  const [dicho, setDicho] = useState('');
  useEffect(() => {
    const espera = setTimeout(() => {
      setDicho(texto);
    }, PAUSA_MS);
    return () => {
      clearTimeout(espera);
    };
  }, [texto]);
  return (
    <p role="status" className="sr-only">
      {dicho}
    </p>
  );
}
