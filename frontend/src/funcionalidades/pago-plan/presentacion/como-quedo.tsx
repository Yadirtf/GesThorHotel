import { useEffect, useRef, type ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { useRefrescarAcceso } from '@/funcionalidades/acceso';

import type { Orden, Situacion } from '../dominio/orden';

export interface EnlacesFinales {
  readonly enlaceInicio: (principal: boolean) => ReactNode;
  readonly enlaceMiPlan: (principal: boolean) => ReactNode;
  /** Con la referencia ya escrita en el mensaje. */
  readonly enlaceReclamo: (referencia: string) => ReactNode;
  /** Con el plan de la orden, para no escribirlo otra vez. */
  readonly enlaceArmarOtraVez: (orden: Orden) => ReactNode;
}

/** El cuerpo de una orden que ya terminó: qué pasó con el dinero y qué sigue. */
export function ComoQuedo({
  orden,
  vista,
  hoy,
  enlaces,
}: {
  readonly orden: Orden;
  readonly vista: Extract<Situacion, 'activa' | 'pagada' | 'devuelta'>;
  readonly hoy: string;
  readonly enlaces: EnlacesFinales;
}) {
  const referencia = orden.pago?.referencia ?? '';
  if (vista === 'devuelta') {
    return (
      <>
        {orden.modo === 'prueba' ? null : (
          <div>
            <p>Si no ves el dinero, pregúntale a tu banco con esta referencia.</p>
            <Referencia>{referencia}</Referencia>
          </div>
        )}
        {orden.vigencia ? enlaces.enlaceArmarOtraVez(orden) : enlaces.enlaceMiPlan(true)}
      </>
    );
  }
  if (vista === 'activa') {
    return (orden.vigencia?.ultimoDia ?? hoy) < hoy ? (
      enlaces.enlaceMiPlan(true)
    ) : (
      <Activa orden={orden} referencia={referencia} enlaces={enlaces} />
    );
  }
  if (orden.modo === 'prueba') {
    return (
      <>
        <Referencia>{referencia}</Referencia>
        {enlaces.enlaceInicio(false)}
      </>
    );
  }
  return (
    <>
      <Aviso tono="info" titulo="Escríbenos para devolverte este dinero">
        <p>El mensaje ya lleva la referencia de este pago:</p>
        <Referencia>{referencia}</Referencia>
      </Aviso>
      <Acciones>
        {enlaces.enlaceReclamo(referencia)}
        {enlaces.enlaceMiPlan(false)}
      </Acciones>
    </>
  );
}

function Activa({
  orden,
  referencia,
  enlaces,
}: {
  readonly orden: Orden;
  readonly referencia: string;
  readonly enlaces: EnlacesFinales;
}) {
  const refrescar = useRefrescarAcceso();
  const listo = useRef(false);
  // El plan puede traer módulos: el menú debe mostrarlos sin recargar.
  useEffect(() => {
    if (listo.current) return;
    listo.current = true;
    void refrescar();
  }, [refrescar]);
  return (
    <>
      <Aviso tono="exito" titulo={`Recibimos ${textoDinero(orden.total)}`}>
        <Referencia>{referencia}</Referencia>
      </Aviso>
      <Acciones>
        {enlaces.enlaceInicio(true)}
        {enlaces.enlaceMiPlan(false)}
      </Acciones>
    </>
  );
}

const Referencia = ({ children }: { readonly children: string }) => (
  <p className="break-all">
    Referencia: <span className="select-all">{children}</span>
  </p>
);

const Acciones = ({ children }: { readonly children: ReactNode }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">{children}</div>
);
