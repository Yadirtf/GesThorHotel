import type { ReactNode } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { Movimiento } from '../dominio/folio';
import { FilaDeCuenta } from './fila-de-cuenta';
import { nombreDe, type Renglon, textoAnulado } from './textos-folio';

type AlAnular = ((movimiento: Movimiento) => void) | null;

/** Los cargos o los pagos, uno debajo de otro como en una suma. */
export function Renglones({
  titulo,
  renglones,
  vacio,
  alAnular,
  children,
}: {
  readonly titulo: string;
  readonly renglones: readonly Renglon[];
  readonly vacio: string;
  /** null: quien mira no puede. */
  readonly alAnular: AlAnular;
  readonly children?: ReactNode;
}) {
  return (
    <Tarjeta className="space-y-2" aria-label={titulo}>
      <h2 className="font-titulo text-subtitulo font-semibold">{titulo}</h2>
      {renglones.length === 0 ? (
        <p className="text-texto-suave">{vacio}</p>
      ) : (
        <ul className="divide-y divide-borde">
          {renglones.map((renglon) => (
            <FilaRenglon key={renglon.id} renglon={renglon} alAnular={alAnular} />
          ))}
        </ul>
      )}
      {children}
    </Tarjeta>
  );
}

function FilaRenglon({
  renglon: { que, detalle, monto, quien, resta, movimiento },
  alAnular,
}: {
  readonly renglon: Renglon;
  readonly alAnular: AlAnular;
}) {
  const anulado = movimiento && textoAnulado(movimiento);
  return (
    <FilaDeCuenta
      {...{ que, detalle, quien, monto }}
      resta={resta === true}
      anulado={anulado ? { estado: resta ? 'Anulada' : 'Anulado', detalle: anulado } : null}
    >
      {movimiento && alAnular ? (
        <Boton
          variante="fantasma"
          className="-mr-3"
          aria-label={`Anular ${nombreDe(movimiento)}, ${textoDinero(monto)}`}
          onClick={() => {
            alAnular(movimiento);
          }}
        >
          Anular
        </Boton>
      ) : null}
    </FilaDeCuenta>
  );
}
