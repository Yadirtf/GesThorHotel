import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import type { Recibir } from './use-recibir';

/** El total que se le dice, siempre a la vista junto al botón. */
export function BarraRecibir({ recibir }: { readonly recibir: Recibir }) {
  const { recibido, elegida, conPrecio, cambioPrecio, tipos, registrando, faltaPermiso, envio } =
    recibir;
  const enviando = envio.enviando !== null;
  const { calculando } = recibir;
  return (
    <BarraAcciones
      fija
      className="mx-0 px-4"
      estado={
        <p aria-live="polite">
          {conPrecio ? (
            <>
              <span className="block text-subtitulo font-semibold text-texto tabular-nums">
                {textoDinero(conPrecio.total)}
              </span>
              {cambioPrecio
                ? `Cambió: antes ${textoDinero(cambioPrecio.antes)}`
                : `${textoNoches(recibido.noches)}, con impuestos incluidos`}
            </>
          ) : elegida ? (
            'Elige un plan'
          ) : tipos ? (
            tipos.length > 0 ? (
              'Elige la habitación'
            ) : (
              'No hay ninguna que entregar'
            )
          ) : calculando ? (
            'Calculando el precio…'
          ) : (
            'No pudimos calcular el precio'
          )}
        </p>
      }
    >
      <Boton
        className="h-auto flex-1 py-2 whitespace-normal sm:flex-none"
        // Mientras se registra al huésped o se le pide permiso, lo que sigue es guardarlo.
        variante={registrando || faltaPermiso ? 'secundario' : 'primario'}
        cargando={enviando || calculando}
        onClick={recibir.recibir}
      >
        {enviando
          ? 'Haciendo check\u2011in…'
          : calculando
            ? 'Calculando…'
            : `Hacer check\u2011in${elegida ? ` en la ${elegida.numero}` : ''}`}
      </Boton>
    </BarraAcciones>
  );
}
