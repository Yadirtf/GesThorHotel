import { type Dinero, formatearDinero } from '@gesthor/dominio';

import { textoPorCiento } from './textos-ocupacion';

/** Lo que no se puede calcular: una raya, y por qué para quien no la ve. */
export function Raya({ porque }: { readonly porque: string }) {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">{porque}</span>
    </>
  );
}

/** Sin ventas no hay promedio, y sin habitaciones no hay entre qué repartir: nunca «$ 0». */
export const DineroOSin = ({
  valor,
  sin = 'Sin ventas',
}: {
  readonly valor: Dinero | null;
  readonly sin?: string;
}) => (valor ? formatearDinero(valor) : <Raya porque={sin} />);

export const SIN_HABITACIONES = 'Sin habitaciones disponibles';
export const PorCiento = ({ valor }: { readonly valor: string | null }) =>
  valor === null ? <Raya porque={SIN_HABITACIONES} /> : textoPorCiento(valor);

/** Una cifra con su nombre, y la sigla que usa el contador a la vista: en el celular no hay dónde pasar el cursor. */
export function Cifra({
  nombre,
  sigla,
  ayuda,
  valor,
  sin,
}: {
  readonly nombre: string;
  readonly sigla?: string;
  readonly ayuda: string;
  readonly valor: Dinero | null;
  readonly sin?: string;
}) {
  return (
    // En fila, los valores quedan a la misma altura aunque un nombre ocupe dos líneas.
    <div className="space-y-1 lg:row-span-2 lg:grid lg:grid-rows-subgrid lg:gap-y-1 border-t border-borde pt-3">
      <dt className="font-semibold">
        {nombre}
        {sigla ? (
          <span className="font-normal whitespace-nowrap text-detalle text-texto-suave">
            {' '}
            · {sigla}
          </span>
        ) : null}
      </dt>
      <dd className="space-y-1">
        <p className="text-subtitulo font-semibold tabular-nums">
          <DineroOSin valor={valor} {...(sin === undefined ? {} : { sin })} />
        </p>
        <p className="text-detalle text-texto-suave">{ayuda}</p>
      </dd>
    </div>
  );
}
