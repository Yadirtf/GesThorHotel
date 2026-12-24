import type { ReactNode } from 'react';

import { textoTelefono } from '@/compartido/dominio/textos-contacto';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Huesped } from '../dominio/huespedes';
import { DocumentoProtegido } from './documento-protegido';

/** Con qué se identifica y cómo contactarlo. */
export function DatosFicha({
  huesped: { huespedId, documento, telefono },
  bloqueada,
}: {
  readonly huesped: Huesped;
  readonly bloqueada: boolean;
}) {
  return (
    <Tarjeta aria-label="Datos del huésped">
      <dl className="space-y-5">
        <Dato nombre="Documento">
          {documento ? (
            <DocumentoProtegido huespedId={huespedId} documento={documento} fijo={bloqueada} />
          ) : (
            'Sin documento'
          )}
        </Dato>
        <Dato nombre="Celular">
          {bloqueada ? (
            'Oculto'
          ) : telefono ? (
            <a
              href={`tel:${telefono}`}
              className="inline-flex min-h-11 items-center font-semibold text-primario underline decoration-primario/40 underline-offset-4 tabular-nums"
            >
              {textoTelefono(telefono)}
            </a>
          ) : (
            'Sin celular'
          )}
        </Dato>
      </dl>
    </Tarjeta>
  );
}

function Dato({ nombre, children }: { readonly nombre: string; readonly children: ReactNode }) {
  return (
    <div className="space-y-1">
      <dt className="text-detalle text-texto-suave">{nombre}</dt>
      <dd className="text-cuerpo">{children}</dd>
    </div>
  );
}
