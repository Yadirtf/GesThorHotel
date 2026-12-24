import type { ReactNode } from 'react';

import type { Fecha } from '@gesthor/dominio';

import type { Movimiento } from '../dominio/actividad';
import { detallesDe } from '../dominio/detalles';
import { contar } from '../dominio/frases';
import { horaDe } from '../dominio/por-dia';

export type EnlaceFicha = (huespedId: string) => ReactNode;

/** Más de estos cambios se abren con un toque: un hecho no puede tapar a los demás del día. */
const A_LA_VISTA = 4;
/** Dónde pasó importa en lo que es de una sede; el equipo, los huéspedes y las sedes son de todo el hotel. */
const DE_UNA_SEDE = /^(?:habitaciones|tarifas|reservas|suscripciones)\.|^folios\.caja-/;

/** Un hecho: quién, qué, de cuánto a cuánto, cuándo y desde dónde. */
export function Fila({
  movimiento,
  hoy,
  variasSedes,
  enlaceFicha,
}: {
  readonly movimiento: Movimiento;
  readonly hoy: Fecha;
  readonly variasSedes: boolean;
  readonly enlaceFicha: EnlaceFicha;
}) {
  const { ocurridoEn, dispositivo, sede, tipo, detalle } = movimiento;
  const { quien, que } = contar(movimiento);
  const lugar = variasSedes && DE_UNA_SEDE.test(tipo) ? sede : null;
  const desde = dispositivo ? `desde un ${dispositivo}` : null;
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-60 space-y-1">
        <p className="wrap-break-word">
          {quien ? <span className="font-semibold">{quien} </span> : null}
          {que}
        </p>
        <Detalles
          lineas={detallesDe(movimiento, hoy)}
          temporada={tipo.startsWith('tarifas.temporada-')}
        />
        <p className="text-texto-suave">
          <time dateTime={ocurridoEn}>{horaDe(ocurridoEn)}</time>
          {[lugar, desde].filter(Boolean).map((dato) => ` · ${dato ?? ''}`)}
        </p>
      </div>
      {detalle.huespedId ? enlaceFicha(detalle.huespedId) : null}
    </div>
  );
}

function Detalles({
  lineas,
  temporada,
}: {
  readonly lineas: readonly string[];
  readonly temporada: boolean;
}) {
  if (lineas.length === 0) return null;
  const lista = (
    <ul className="space-y-0.5 wrap-break-word text-texto-suave">
      {lineas.map((linea, posicion) => (
        <li key={posicion}>{linea}</li>
      ))}
    </ul>
  );
  if (lineas.length <= A_LA_VISTA) return lista;
  return (
    <Plegado resumen={temporada ? 'Ver los detalles' : `Ver los ${lineas.length} cambios`}>
      {lista}
    </Plegado>
  );
}

/** Entradas y salidas seguidas, en un renglón que se abre: no son lo que se viene a buscar. */
export function Rutina({ movimientos }: { readonly movimientos: readonly Movimiento[] }) {
  return (
    <Plegado resumen={`${movimientos.length} entradas y salidas de la app`}>
      <ul className="space-y-1 wrap-break-word">
        {movimientos.map((movimiento) => {
          const { quien, que } = contar(movimiento);
          return (
            <li key={movimiento.id}>
              {quien} {que}
              <span className="text-texto-suave">
                {' · '}
                <time dateTime={movimiento.ocurridoEn}>{horaDe(movimiento.ocurridoEn)}</time>
                {movimiento.dispositivo ? ` · desde un ${movimiento.dispositivo}` : ''}
              </span>
            </li>
          );
        })}
      </ul>
    </Plegado>
  );
}

function Plegado({
  resumen,
  children,
}: {
  readonly resumen: string;
  readonly children: ReactNode;
}) {
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primario underline underline-offset-4">
        {resumen}
      </summary>
      {children}
    </details>
  );
}
