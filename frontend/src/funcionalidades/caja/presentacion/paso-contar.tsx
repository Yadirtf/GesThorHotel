import type { ReactNode } from 'react';

import { type Medio, medioEnFrase, TEXTO_MEDIO } from '@/compartido/dominio/medios-pago';
import { BarraAcciones } from '@/compartido/ui/barra-acciones';
import { Boton } from '@/compartido/ui/boton';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { Tarjeta } from '@/compartido/ui/tarjeta';

import { PUEDEN_IR_EN_CONTRA } from '../dominio/conteo';
import { ContarBilletes } from './contar-billetes';
import { MediosEnContra } from './medios-en-contra';
import type { CerrarCaja } from './use-cerrar-caja';

const AYUDA: Readonly<Record<(typeof PUEDEN_IR_EN_CONTRA)[number], string>> = {
  tarjeta: 'Lo que suman los comprobantes del datáfono.',
  nequi: 'Lo que entró a Nequi en este turno.',
  transferencia: 'Lo que entró al banco en este turno.',
};

const errorDe = ({ escrito, revisar }: CerrarCaja, medio: Medio, falta: string) =>
  revisar && escrito[medio] === '' ? falta : undefined;

/** Primer paso: cuánto hay de verdad. No se dice cuánto debería haber, para que se cuente y no se copie. */
export function PasoContar({
  cerrar,
  enlaceCaja,
}: {
  readonly cerrar: CerrarCaja;
  readonly enlaceCaja: ReactNode;
}) {
  return (
    <>
      <Cajon cerrar={cerrar} />
      <OtrosMedios cerrar={cerrar} />
      <BarraAcciones
        fija
        className="mx-0 px-0 *:*:flex-1 *:*:py-2 *:*:whitespace-normal sm:*:*:flex-none"
      >
        {enlaceCaja}
        <Boton type="submit" cargando={cerrar.enviando}>
          {cerrar.enviando ? 'Comparando…' : 'Cerrar caja'}
        </Boton>
      </BarraAcciones>
    </>
  );
}

function Cajon({ cerrar }: { readonly cerrar: CerrarCaja }) {
  const ponerEfectivo = (cifras: string) => {
    cerrar.contar('efectivo', cifras);
  };
  return (
    <Tarjeta aria-labelledby="titulo-efectivo" className="space-y-4">
      <h2 id="titulo-efectivo" className="font-titulo text-subtitulo font-semibold">
        El cajón
      </h2>
      <CampoDinero
        etiqueta="Efectivo en el cajón"
        ayuda="Todo lo que hay, con la base incluida."
        cifras={cerrar.escrito.efectivo}
        alCambiar={ponerEfectivo}
        error={errorDe(cerrar, 'efectivo', 'Escribe cuánto efectivo hay, o 0 si no hay')}
      />
      <ContarBilletes
        billetes={cerrar.billetes}
        efectivo={cerrar.escrito.efectivo}
        alContar={cerrar.contarBilletes}
        alUsar={ponerEfectivo}
      />
    </Tarjeta>
  );
}

function OtrosMedios({ cerrar }: { readonly cerrar: CerrarCaja }) {
  const { escrito, enContra, contar } = cerrar;
  return (
    <Tarjeta aria-labelledby="titulo-otros" className="space-y-4">
      <div className="space-y-1">
        <h2 id="titulo-otros" className="font-titulo text-subtitulo font-semibold">
          Lo que no es efectivo
        </h2>
        <p className="text-texto-suave">
          Escribe lo que recibiste menos lo que devolviste. Si no hubo, escribe 0.
        </p>
      </div>
      {PUEDEN_IR_EN_CONTRA.map((medio) => (
        <CampoDinero
          key={medio}
          etiqueta={`${TEXTO_MEDIO[medio]}${enContra.has(medio) ? ': devolviste de más' : ''}`}
          ayuda={enContra.has(medio) ? 'Lo que devolviste menos lo que recibiste.' : AYUDA[medio]}
          cifras={escrito[medio]}
          alCambiar={(cifras) => {
            contar(medio, cifras);
          }}
          error={errorDe(
            cerrar,
            medio,
            `Escribe cuánto hubo por ${medioEnFrase(medio)}, o 0 si no hubo`,
          )}
        />
      ))}
      <MediosEnContra enContra={enContra} alCambiar={cerrar.ponerEnContra} />
    </Tarjeta>
  );
}
