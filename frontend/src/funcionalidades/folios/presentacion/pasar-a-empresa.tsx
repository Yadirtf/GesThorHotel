import { Boton } from '@/compartido/ui/boton';

import { debe, type Folio, lasQueDeben } from '../dominio/folio';
import { type Traslados, vigenteDe } from '../dominio/traslado';
import { textoPorQuien } from './textos-empresa';
import type { LoDeLaEmpresa } from './use-traslados';

/** Las cuentas que se le pueden pasar a una empresa: si la reserva no viene por una, elegirla no es de todos. */
export const lasQuePasan = (folio: Folio, traslados: Traslados, elige: boolean) =>
  lasQueDeben(folio).filter(
    ({ numero }) => elige || traslados.empresa !== null || vigenteDe(traslados, numero),
  );

/** Junto a lo que falta: si lo paga una empresa, y el botón para pasárselo (#101). */
export function PasarAEmpresa({
  folio,
  deEmpresa: { leido, alDia, fallo, cargando, reintentar },
  puedeAnularPagos: elige,
  alPasar,
}: {
  readonly folio: Folio;
  readonly deEmpresa: LoDeLaEmpresa;
  /** Puede decir a cuál empresa aunque la reserva no venga por una. */
  readonly puedeAnularPagos: boolean;
  readonly alPasar: () => void;
}) {
  if (!debe(folio)) return null;
  if (fallo) {
    return (
      <div className="space-y-2">
        <p>No pudimos ver si la paga una empresa.</p>
        <Boton variante="secundario" cargando={cargando} onClick={reintentar}>
          Reintentar
        </Boton>
      </div>
    );
  }
  if (!leido || !alDia) return null;
  const { empresa, desde } = leido;
  const sePuede =
    desde === null &&
    lasQuePasan(folio, leido, elige).length > 0 &&
    (!empresa || (empresa.conCredito && !empresa.archivada));
  if (!empresa && !sePuede) return null;
  const conocida = empresa !== null || leido.traslados.some((t) => !t.deshecho);
  return (
    <div className="space-y-3">
      {empresa ? <p>{textoPorQuien(empresa, desde)}</p> : null}
      {sePuede ? (
        <Boton
          variante={conocida ? 'secundario' : 'fantasma'}
          className={
            conocida
              ? 'w-full py-2 whitespace-normal'
              : '-ml-(--relleno-control) text-left whitespace-normal'
          }
          onClick={alPasar}
        >
          Pasar la cuenta a {conocida ? 'la' : 'una'} empresa
        </Boton>
      ) : null}
    </div>
  );
}
