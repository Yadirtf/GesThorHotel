import type { ReactNode, Ref } from 'react';

import type { Fecha } from '@gesthor/dominio';

import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Movimiento } from '../dominio/actividad';
import { detallesDe } from '../dominio/detalles';
import { contar } from '../dominio/frases';
import { horaDe, porDia } from '../dominio/por-dia';

export type EnlaceFicha = (huespedId: string) => ReactNode;

/** Más de estos cambios se abren con un toque: un hecho no puede tapar a los demás del día. */
const A_LA_VISTA = 4;
/** Dónde pasó importa en lo que es de una sede; el equipo, los huéspedes y las sedes son de todo el hotel. */
const DE_UNA_SEDE = /^(?:habitaciones|tarifas|reservas|suscripciones)\./;

/** Un bloque por día, del más reciente al más antiguo. */
export function ListaActividad({
  movimientos,
  hoy,
  variasSedes,
  enlaceFicha,
  primeroNuevo,
}: {
  readonly movimientos: readonly Movimiento[];
  readonly hoy: Fecha;
  readonly variasSedes: boolean;
  readonly enlaceFicha: EnlaceFicha;
  /** El primero que trajo «Ver más»: recibe el foco. */
  readonly primeroNuevo: { readonly id: string | null; readonly ref: Ref<HTMLLIElement> };
}) {
  return porDia(movimientos, hoy).map(({ fecha, titulo, movimientos: propios }) => (
    <Tarjeta key={fecha} aria-labelledby={`dia-${fecha}`} className="space-y-2">
      <h2 id={`dia-${fecha}`} className="font-titulo text-subtitulo font-semibold">
        {titulo}
      </h2>
      <ol className="divide-y divide-borde">
        {propios.map((movimiento) => (
          <li
            key={movimiento.id}
            {...(movimiento.id === primeroNuevo.id ? { ref: primeroNuevo.ref } : {})}
            tabIndex={movimiento.id === primeroNuevo.id ? -1 : undefined}
            className="scroll-mt-24 py-3 outline-none last:pb-0"
          >
            <Fila
              movimiento={movimiento}
              hoy={hoy}
              variasSedes={variasSedes}
              enlaceFicha={enlaceFicha}
            />
          </li>
        ))}
      </ol>
    </Tarjeta>
  ));
}

function Fila({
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
        <Detalles lineas={detallesDe(movimiento, hoy)} />
        <p className="text-texto-suave">
          <time dateTime={ocurridoEn}>{horaDe(ocurridoEn)}</time>
          {[lugar, desde].filter(Boolean).map((dato) => ` · ${dato ?? ''}`)}
        </p>
      </div>
      {detalle.huespedId ? enlaceFicha(detalle.huespedId) : null}
    </div>
  );
}

function Detalles({ lineas }: { readonly lineas: readonly string[] }) {
  if (lineas.length === 0) return null;
  const lista = (
    <ul className="space-y-0.5 wrap-break-word text-texto-suave">
      {lineas.map((linea) => (
        <li key={linea}>{linea}</li>
      ))}
    </ul>
  );
  if (lineas.length <= A_LA_VISTA) return lista;
  return (
    <details>
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-primario underline underline-offset-4">
        Ver los {lineas.length} datos
      </summary>
      {lista}
    </details>
  );
}
