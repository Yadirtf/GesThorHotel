import { textoCuando } from '@/compartido/dominio/textos-tiempo';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { estaDividida } from '../dominio/cuentas';
import { debe, type Folio } from '../dominio/folio';
import type { Traslado } from '../dominio/traslado';
import { FilaDeCuenta } from './fila-de-cuenta';
import { nombreCuenta } from './textos-cuentas';
import { textoDeshecho } from './textos-empresa';
import type { LoDeLaEmpresa } from './use-traslados';

/** Lo que ya no se le cobra al huésped porque lo debe una empresa. */
export function ACargoDeEmpresa({
  folio,
  deEmpresa: { leido, alDia, fallo, cargando, reintentar },
  alDeshacer,
}: {
  readonly folio: Folio;
  readonly deEmpresa: LoDeLaEmpresa;
  /** null: quien mira no puede. */
  readonly alDeshacer: ((traslado: Traslado) => void) | null;
}) {
  const traslados = leido?.traslados ?? [];
  // Si además falta algo por pagar, ya se dice junto al saldo.
  const noSeVe = fallo && !leido && !folio.trasladado.esCero() && !debe(folio);
  if (traslados.length === 0 && !noSeVe) return null;
  return (
    <Tarjeta className="space-y-2" aria-label="A cargo de la empresa">
      <h2 className="font-titulo text-subtitulo font-semibold">A cargo de la empresa</h2>
      {noSeVe ? (
        <div className="space-y-3">
          <p>No pudimos ver a cuál empresa se le pasó.</p>
          <Boton variante="secundario" cargando={cargando} onClick={reintentar}>
            Reintentar
          </Boton>
        </div>
      ) : (
        <ul className="divide-y divide-borde">
          {traslados.map((t) => (
            <Fila key={t.id} traslado={t} folio={folio} alDeshacer={alDia ? alDeshacer : null} />
          ))}
        </ul>
      )}
      {!alDeshacer && traslados.some((t) => !t.deshecho) ? (
        <p className="text-detalle text-texto-suave">
          Si hay que deshacerlo, pídeselo al dueño o al administrador.
        </p>
      ) : null}
    </Tarjeta>
  );
}

function Fila({
  traslado: t,
  folio,
  alDeshacer,
}: {
  readonly traslado: Traslado;
  readonly folio: Folio;
  readonly alDeshacer: ((traslado: Traslado) => void) | null;
}) {
  const que = t.razonSocial ?? 'La empresa de esta reserva';
  const deshecho = textoDeshecho(t);
  return (
    <FilaDeCuenta
      que={que}
      detalle={[
        textoCuando(t.registradoEn),
        ...(estaDividida(folio) ? [nombreCuenta(t.cuenta)] : []),
      ].join(' · ')}
      monto={t.monto}
      anulado={deshecho === null ? null : { estado: 'Deshecho', detalle: deshecho }}
    >
      {alDeshacer ? (
        <Boton
          variante="fantasma"
          className="-mr-3"
          aria-label={`Deshacer lo que debe ${que}, ${textoDinero(t.monto)}`}
          onClick={() => {
            alDeshacer(t);
          }}
        >
          Deshacer
        </Boton>
      ) : null}
    </FilaDeCuenta>
  );
}
