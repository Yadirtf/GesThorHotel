import { TEXTO_MEDIO } from '@/compartido/dominio/medios-pago';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { RenglonArqueo } from '../dominio/caja';
import { TEXTO_MOTIVO } from './textos-caja';

/** Lo contado frente a lo esperado, un medio a la vez. */
export function ArqueoMedios({ arqueo }: { readonly arqueo: readonly RenglonArqueo[] }) {
  return (
    <ul className="divide-y divide-borde">
      {arqueo.map((renglon) => (
        <Medio key={renglon.medio} renglon={renglon} />
      ))}
    </ul>
  );
}

function Medio({
  renglon: { medio, esperado, contado, diferencia, motivo, anuladoDespues },
}: {
  readonly renglon: RenglonArqueo;
}) {
  return (
    <li className="space-y-1 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <p className="font-semibold">{TEXTO_MEDIO[medio]}</p>
        <p className="tabular-nums">{textoDinero(contado)}</p>
      </div>
      {diferencia.esCero() ? null : (
        <p className="text-texto-suave">
          <span className="font-semibold text-texto">
            {diferencia.esNegativo() ? 'Faltaron' : 'Sobraron'}{' '}
            {textoDinero(diferencia.esNegativo() ? diferencia.negar() : diferencia)}
          </span>
          . Debía haber {textoDinero(esperado)}.{motivo ? ` ${TEXTO_MOTIVO[motivo]}.` : ''}
        </p>
      )}
      {anuladoDespues.esCero() ? null : (
        <p className="text-texto-suave">
          Después del cierre se{' '}
          {anuladoDespues.esNegativo()
            ? `anularon pagos por ${textoDinero(anuladoDespues.negar())}`
            : `anularon devoluciones por ${textoDinero(anuladoDespues)}`}
          . El cierre no cambia.
        </p>
      )}
    </li>
  );
}
