import { enfocarPrimerError } from '@/compartido/ui/enfocar-error';
import type { Anotar, Pedido } from '@/compartido/ui/use-anotar';

import { useAbrirCaja } from './use-abrir-caja';

/** Mandar lo escrito. Sin caja abierta no se registra dinero: se abre ahí mismo y se manda lo mismo, con su id. */
export function useEnviarConCaja<P extends Pedido>(
  { intento, duda, enviar }: Pick<Anotar<P>, 'intento' | 'duda' | 'enviar'>,
  {
    listo,
    alEnviar,
  }: {
    /** Lo escrito ya se puede mandar. */
    readonly listo: boolean;
    /** false: falta algo por escribir, y no mandó nada. */
    readonly alEnviar: () => boolean;
  },
) {
  const caja = useAbrirCaja();
  const faltaCaja = !duda && intento?.error === 'caja-cerrada';
  return {
    ...{ caja, faltaCaja },
    enviar: async (formulario: HTMLFormElement): Promise<void> => {
      if (duda && intento) {
        enviar(intento.pedido);
        return;
      }
      // Con el pago mal escrito no se abre: quedaría abierta y sin él. Se señala todo de una vez.
      if (faltaCaja && !listo) caja.marcar();
      const lista = !faltaCaja || !listo || (await caja.abrir());
      if (!lista || !alEnviar()) enfocarPrimerError(formulario);
    },
  };
}
