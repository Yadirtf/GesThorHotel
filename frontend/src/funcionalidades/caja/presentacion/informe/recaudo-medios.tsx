import type { ReactNode } from 'react';

import { TEXTO_MEDIO } from '@/compartido/dominio/medios-pago';
import { cn } from '@/compartido/ui/cn';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { huboMovimiento, type Recaudo } from '../../dominio/informe';
import { renglonesDe } from './textos-informe-caja';

const Renglon = ({
  nombre,
  resaltado = false,
  children,
}: {
  nombre: string;
  resaltado?: boolean;
  children: ReactNode;
}) => (
  <div
    className={cn(
      'flex flex-wrap justify-between gap-x-4',
      resaltado && 'font-semibold text-texto',
    )}
  >
    <dt className="text-pretty">{nombre}</dt>
    <dd className="ml-auto whitespace-nowrap tabular-nums">{children}</dd>
  </div>
);

/** Lo que faltó y lo que sobró, sin restar uno del otro. */
function AlContar({ faltante, sobrante }: Pick<Recaudo, 'faltante' | 'sobrante'>) {
  return (
    <>
      {faltante.esCero() ? null : (
        <Renglon resaltado nombre="Faltó al contar">
          {textoDinero(faltante)}
        </Renglon>
      )}
      {sobrante.esCero() ? null : (
        <Renglon resaltado nombre="Sobró al contar">
          {textoDinero(sobrante)}
        </Renglon>
      )}
    </>
  );
}

/** Una tarjeta por forma de pago, sin total: sumarlas taparía lo que falta en una con lo que sobra en otra. */
export function RecaudoMedios({
  medios,
  sinConteo = false,
}: {
  readonly medios: readonly Recaudo[];
  /** Lo que faltó o sobró ya se dijo al lado. */
  readonly sinConteo?: boolean;
}) {
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
      {medios.map((r) => (
        <li key={r.medio}>
          <Tarjeta className="h-full space-y-3">
            <h3 className="font-semibold">{TEXTO_MEDIO[r.medio]}</h3>
            <p className="font-titulo text-subtitulo font-semibold tabular-nums">
              {textoDinero(r.neto)}
            </p>
            {huboMovimiento(r) ? (
              <dl className="space-y-1 text-texto-suave">
                {renglonesDe(r).map(([nombre, valor]) => (
                  <Renglon key={nombre} nombre={nombre}>
                    {textoDinero(valor)}
                  </Renglon>
                ))}
              </dl>
            ) : (
              <p className="text-texto-suave">Sin movimientos</p>
            )}
            {/* Aparte: no entra en la resta de arriba. */}
            {sinConteo || (r.faltante.esCero() && r.sobrante.esCero()) ? null : (
              <dl className="space-y-1 border-t border-borde pt-3">
                <AlContar {...r} />
              </dl>
            )}
          </Tarjeta>
        </li>
      ))}
    </ul>
  );
}

/** Lo mismo en pocas líneas, para una persona. */
export function RecaudoBreve({ medios }: { readonly medios: readonly Recaudo[] }) {
  const conAlgo = medios.filter(huboMovimiento);
  if (conAlgo.length === 0) return <p className="text-texto-suave">Sin movimientos</p>;
  return (
    <ul className="divide-y divide-borde">
      {conAlgo.map((r) => (
        <li key={r.medio} className="py-2 first:pt-0 last:pb-0">
          <dl className="space-y-1">
            <Renglon nombre={TEXTO_MEDIO[r.medio]}>{textoDinero(r.neto)}</Renglon>
            <AlContar {...r} />
          </dl>
        </li>
      ))}
    </ul>
  );
}
