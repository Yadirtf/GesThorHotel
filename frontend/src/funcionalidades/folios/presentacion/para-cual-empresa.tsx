import { useId, useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { textoNit } from '@/compartido/ui/texto-nit';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';
import { ElegirCompania } from '@/funcionalidades/companias';

import { type EmpresaQuePaga, quienPaga, type Traslados, vigenteDe } from '../dominio/traslado';

type AlElegir = (empresa: EmpresaQuePaga | null) => void;

/** A quién se le pasa: la de la reserva, la que ya paga esa cuenta, o la que se elija. */
export function ParaCual({
  traslados,
  cuenta,
  paga,
  alElegir,
  error,
}: {
  readonly traslados: Traslados;
  readonly cuenta: number;
  readonly paga: EmpresaQuePaga | null;
  readonly alElegir: AlElegir;
  readonly error: string | undefined;
}) {
  const [cambia, setCambia] = useState(false);
  if (!paga) return <Elegir alElegir={alElegir} error={error} enfocar={cambia} />;
  const deAntes = traslados.empresa === null && vigenteDe(traslados, cuenta) !== undefined;
  if (quienPaga(traslados, cuenta)) return <Cual empresa={paga} deAntes={deAntes} />;
  return (
    // Al elegirla se va el botón que tenía el foco.
    <ZonaEnfocada>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <Cual empresa={paga} deAntes={false} />
        <Boton
          variante="fantasma"
          onClick={() => {
            setCambia(true);
            alElegir(null);
          }}
        >
          Cambiar
        </Boton>
      </div>
    </ZonaEnfocada>
  );
}

const Cual = ({
  empresa: { razonSocial, nit },
  deAntes,
}: {
  readonly empresa: EmpresaQuePaga;
  /** Ya paga lo anterior de esta cuenta. */
  readonly deAntes: boolean;
}) => (
  <div className="min-w-0">
    <p className="font-semibold wrap-break-word">{razonSocial ?? 'La empresa de esta reserva'}</p>
    {nit ? <p className="text-detalle text-texto-suave tabular-nums">{textoNit(nit)}</p> : null}
    {razonSocial ? null : (
      <p className="text-detalle text-texto-suave">
        No podemos mostrarte cuál es porque el huésped no dio permiso.
      </p>
    )}
    {deAntes ? (
      <p className="text-detalle text-texto-suave">
        Lo anterior de esta cuenta ya está a su cargo. Esto va a la misma.
      </p>
    ) : null}
  </div>
);

function Elegir({
  alElegir,
  error,
  enfocar,
}: {
  readonly alElegir: AlElegir;
  readonly error: string | undefined;
  /** Volvió con «Cambiar»: ese botón tenía el foco. */
  readonly enfocar: boolean;
}) {
  const id = useId();
  return (
    <div
      role="group"
      aria-label="Empresa"
      aria-describedby={error ? id : undefined}
      {...(error ? { 'data-invalido': '', tabIndex: -1 } : {})}
      className="space-y-3 rounded-control"
    >
      {error ? (
        <p id={id} className="font-medium text-peligro">
          {error}
        </p>
      ) : null}
      <ElegirCompania
        titulo="¿A cuál empresa?"
        soloConPlazo
        actual={null}
        enfocar={enfocar}
        enlaceNueva={null}
        alElegir={alElegir}
      />
    </div>
  );
}
