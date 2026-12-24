import { type ReactNode, useId, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { ErrorCampo } from '@/compartido/ui/partes-campo';
import { textoNit } from '@/compartido/ui/texto-nit';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import { type CompaniaOpcion, ElegirCompania } from '@/funcionalidades/companias';

/**
 * Por cuál empresa o agencia viene (#92). La mayoría no viene por ninguna: es un solo botón que se puede pasar de largo.
 */
export function SeccionEmpresa({
  compania,
  eligiendo,
  error,
  enlaceNueva,
  alEligiendo,
  alElegir,
}: {
  readonly compania: CompaniaOpcion | null;
  readonly eligiendo: boolean;
  readonly error: string | undefined;
  /** Solo para quien puede registrarlas. */
  readonly enlaceNueva: ReactNode;
  readonly alEligiendo: (eligiendo: boolean) => void;
  readonly alElegir: (compania: CompaniaOpcion | null) => void;
}) {
  // Al volver a la pantalla ya estaba así: no se le quita el foco a nada.
  const [hizoAlgo, setHizoAlgo] = useState(false);
  const pasar = (abierta: boolean) => {
    setHizoAlgo(true);
    alEligiendo(abierta);
  };
  const contenido = eligiendo ? (
    <Eligiendo
      {...{ compania, error, enlaceNueva }}
      enfocar={hizoAlgo}
      alCancelar={() => {
        pasar(false);
      }}
      alElegir={(elegida) => {
        alElegir(elegida);
        pasar(false);
      }}
    />
  ) : compania ? (
    <Elegida
      compania={compania}
      alCambiar={() => {
        pasar(true);
      }}
      alQuitar={() => {
        alElegir(null);
        pasar(false);
      }}
    />
  ) : (
    <Boton
      variante="secundario"
      onClick={() => {
        pasar(true);
      }}
    >
      Viene por una empresa
    </Boton>
  );
  // Al elegir, quitar o cancelar, el botón que se tocó ya no está.
  return hizoAlgo && !eligiendo ? (
    <ZonaEnfocada key={compania?.companiaId ?? 'ninguna'}>{contenido}</ZonaEnfocada>
  ) : (
    contenido
  );
}

function Eligiendo({
  compania,
  error,
  enfocar,
  enlaceNueva,
  alCancelar,
  alElegir,
}: {
  readonly compania: CompaniaOpcion | null;
  readonly error: string | undefined;
  readonly enfocar: boolean;
  readonly enlaceNueva: ReactNode;
  readonly alCancelar: () => void;
  readonly alElegir: (compania: CompaniaOpcion) => void;
}) {
  const id = useId();
  return (
    <div
      role="group"
      aria-label="Empresa o agencia"
      aria-describedby={error ? id : undefined}
      {...(error ? { 'data-invalido': '', tabIndex: -1 } : {})}
      className="space-y-4 rounded-control"
    >
      {/* Arriba: la lista puede ser larga. */}
      <div className="flex justify-end">
        <Boton variante="secundario" aria-label="Cancelar, sin elegir empresa" onClick={alCancelar}>
          Cancelar
        </Boton>
      </div>
      {error ? <ErrorCampo id={id}>{error}</ErrorCampo> : null}
      <ElegirCompania
        actual={compania?.companiaId ?? null}
        {...{ enfocar, enlaceNueva, alElegir }}
      />
    </div>
  );
}

function Elegida({
  compania: { razonSocial, nit },
  alCambiar,
  alQuitar,
}: {
  readonly compania: CompaniaOpcion;
  readonly alCambiar: () => void;
  readonly alQuitar: () => void;
}) {
  return (
    <ListaFichas etiqueta="Empresa de la reserva">
      <Ficha
        titulo={razonSocial}
        accionDebajo
        detalles={[`Viene por esta empresa · ${textoNit(nit)}`]}
        accion={
          <div className="flex flex-wrap gap-2">
            <Boton
              variante="secundario"
              aria-label={`Cambiar ${razonSocial} por otra empresa`}
              onClick={alCambiar}
            >
              Cambiar
            </Boton>
            <Boton variante="secundario" aria-label={`Quitar ${razonSocial}`} onClick={alQuitar}>
              Quitar
            </Boton>
          </div>
        }
      />
    </ListaFichas>
  );
}
