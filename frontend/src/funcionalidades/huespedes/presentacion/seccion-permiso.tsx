import { type ReactNode, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Huesped } from '../dominio/huespedes';
import { ConAutorizacion } from './con-autorizacion';
import { NuevaAutorizacion } from './nueva-autorizacion';
import { RetirarAutorizacion } from './retirar-autorizacion';
import { ETIQUETA_CANAL } from './textos-huespedes';

const FECHA = new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' });

interface PropiedadesSeccionPermiso {
  readonly huesped: Huesped;
  readonly enlaceContacto: ReactNode;
  readonly claseEnlace: string;
  /** Lo que quedó hecho, para decirlo en la ficha. */
  readonly alLograr: (hecho: string) => void;
}

/** Cuándo y cómo autorizó, y lo que puede pedir: retirarla o darla de nuevo. */
export function SeccionPermiso({
  huesped,
  enlaceContacto,
  claseEnlace,
  alLograr,
}: PropiedadesSeccionPermiso) {
  const { estado, canal, registradaEn } = huesped.autorizacion;
  const vigente = estado === 'otorgada';
  const como = `${ETIQUETA_CANAL[canal].toLowerCase().replace('whatsapp', 'WhatsApp')}, el ${FECHA.format(new Date(registradaEn))}`;
  return (
    <Tarjeta aria-labelledby="titulo-permiso" className="space-y-4">
      <h2 id="titulo-permiso" className="font-titulo text-subtitulo font-semibold">
        Autorización de datos
      </h2>
      <p>
        {vigente ? 'Autorizó' : 'Retiró su autorización'} {como}.
      </p>
      {vigente ? (
        <RetirarAutorizacion
          huespedId={huesped.huespedId}
          alLograr={() => {
            alLograr('Registramos que retiró su autorización');
          }}
        />
      ) : null}
      {vigente ? null : (
        <VolverAAutorizar {...{ huesped, enlaceContacto, claseEnlace, alLograr }} />
      )}
    </Tarjeta>
  );
}

function VolverAAutorizar({
  huesped,
  enlaceContacto,
  claseEnlace,
  alLograr,
}: PropiedadesSeccionPermiso) {
  const [abierta, setAbierta] = useState(false);
  if (!abierta) {
    return (
      <Boton
        variante="secundario"
        onClick={() => {
          setAbierta(true);
        }}
      >
        Registrar nueva autorización
      </Boton>
    );
  }
  return (
    <ConAutorizacion enlaceContacto={enlaceContacto}>
      {(autorizacion) => (
        <NuevaAutorizacion
          huesped={huesped}
          autorizacion={autorizacion}
          claseEnlace={claseEnlace}
          alCancelar={() => {
            setAbierta(false);
          }}
          alLograr={() => {
            alLograr('Guardamos su nueva autorización');
          }}
        />
      )}
    </ConAutorizacion>
  );
}
