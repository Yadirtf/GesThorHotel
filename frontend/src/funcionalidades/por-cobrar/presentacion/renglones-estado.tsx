import type { ReactNode } from 'react';

import { textoCuando } from '@/compartido/dominio/textos-tiempo';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';
import { type ColumnaTabla, Tabla } from '@/compartido/ui/tabla';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import type { LoPagado, Renglon } from '../dominio/estado-de-cuenta';
import {
  deshechoDe,
  detalleDe,
  enFrase,
  nombreRenglon,
  registradoComo,
  textoQuien,
} from './textos-estado';

export interface PropiedadesRenglones {
  readonly renglones: readonly Renglon[];
  /** Con varias, en cuál fue cada cosa. null: el hotel tiene una sola. */
  readonly nombreSede: ((sedeId: string) => string) | null;
  /** «Reserva 1203» como enlace; null si quien mira no puede abrirla. */
  readonly enlaceReserva: ((renglon: { reservaId: string; texto: string }) => ReactNode) | null;
  /** La reserva solo se abre en su sede. */
  readonly sedeId: string;
  /** null: quien mira no puede. */
  readonly alAnular: ((cual: LoPagado) => void) | null;
  /** También lo que recibió en su propia caja. */
  readonly anulaLoSuyo: boolean;
}

const columna = (
  clave: string,
  encabezado: string,
  celda: (r: Renglon) => ReactNode,
  alinear: 'inicio' | 'fin' = 'inicio',
): ColumnaTabla<Renglon> => ({ clave, encabezado, celda, alinear });

export function TablaRenglones(de: PropiedadesRenglones) {
  const { nombreSede } = de;
  return (
    <Tabla
      titulo="Cuentas y pagos"
      tituloOculto
      filas={de.renglones}
      claveFila={({ id }) => id}
      columnas={[
        columna('fecha', 'Fecha', (r) => (
          <span className="whitespace-nowrap">{textoCuando(r.registradoEn)}</span>
        )),
        columna('que', 'Detalle', (r) => <Que renglon={r} {...de} />),
        ...(nombreSede ? [columna('sede', 'Sede', (r) => nombreSede(r.sedeId))] : []),
        columna('quien', 'Quién', (r) => textoQuien(r.porQuien)),
        columna(
          'valor',
          'Valor',
          (r) => (
            <div className="flex flex-col items-end">
              <Valor renglon={r} />
              <Anular renglon={r} {...de} />
            </div>
          ),
          'fin',
        ),
      ]}
    />
  );
}

/** En el celular, uno debajo de otro como en una suma. */
export function ListaRenglones(de: PropiedadesRenglones) {
  const { nombreSede } = de;
  return (
    <Tarjeta aria-label="Cuentas y pagos">
      <ul className="divide-y divide-borde">
        {de.renglones.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-x-4 py-3">
            <div className="min-w-0 flex-1 basis-40">
              <Que
                renglon={r}
                {...de}
                registro={[
                  `${r.deshecho ? `${registradoComo(r)} el ` : ''}${textoCuando(r.registradoEn)}`,
                  ...[nombreSede?.(r.sedeId), textoQuien(r.porQuien)],
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            </div>
            <div className="ml-auto flex shrink-0 flex-col items-end">
              <Valor renglon={r} />
              <Anular renglon={r} {...de} />
            </div>
          </li>
        ))}
      </ul>
    </Tarjeta>
  );
}

/** Lo deshecho sigue en su lugar, tachado: explica por qué cambió lo que debe. */
function Que({
  renglon,
  sedeId,
  enlaceReserva,
  registro = null,
}: {
  readonly renglon: Renglon;
  /** Cuándo, dónde y quién, si no va en columnas. */
  readonly registro?: string | null;
} & Pick<PropiedadesRenglones, 'sedeId' | 'enlaceReserva'>) {
  const deshecho = deshechoDe(renglon);
  const detalle = detalleDe(renglon);
  const texto = nombreRenglon(renglon);
  return (
    <>
      <div className={`font-medium ${deshecho ? 'text-texto-suave' : ''}`}>
        {renglon.clase === 'cuenta' && renglon.sedeId === sedeId && enlaceReserva
          ? enlaceReserva({ reservaId: renglon.reservaId, texto })
          : texto}
      </div>
      {detalle ? <p className="text-detalle text-texto-suave">{detalle}</p> : null}
      {registro ? <p className="text-detalle text-texto-suave">{registro}</p> : null}
      {deshecho ? (
        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-detalle text-texto-suave">
          <InsigniaEstado tono="neutro">{deshecho.estado}</InsigniaEstado> {deshecho.detalle}
        </p>
      ) : null}
    </>
  );
}

function Valor({ renglon: { clase, monto, deshecho } }: { readonly renglon: Renglon }) {
  const valor = textoDinero(monto);
  return deshecho ? (
    <span className="whitespace-nowrap text-texto-suave tabular-nums">
      <span className="sr-only">No cuenta: </span>
      <s>{valor}</s>
    </span>
  ) : (
    <span className="font-semibold whitespace-nowrap tabular-nums">
      {clase === 'cuenta' ? null : (
        <>
          <span className="sr-only">menos </span>
          <span aria-hidden="true">− </span>
        </>
      )}
      {valor}
    </span>
  );
}

function Anular({
  renglon,
  sedeId,
  alAnular,
  anulaLoSuyo,
}: { readonly renglon: Renglon } & Pick<
  PropiedadesRenglones,
  'sedeId' | 'alAnular' | 'anulaLoSuyo'
>) {
  if (!alAnular || renglon.clase === 'cuenta' || renglon.deshecho || renglon.sedeId !== sedeId)
    return null;
  if (renglon.clase === 'pago' && renglon.enTuCaja && !anulaLoSuyo) {
    return (
      <span className="max-w-48 text-right text-detalle text-texto-suave">
        Lo registraste tú: lo anula el dueño u otro administrador.
      </span>
    );
  }
  return (
    <Boton
      variante="fantasma"
      className="-mr-3"
      aria-label={`Anular ${enFrase(renglon)}, ${textoDinero(renglon.monto)}`}
      onClick={() => {
        alAnular(renglon);
      }}
    >
      Anular
    </Boton>
  );
}
