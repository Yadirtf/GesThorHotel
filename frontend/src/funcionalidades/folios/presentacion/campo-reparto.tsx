import { type Dinero } from '@gesthor/dominio';
import { useState } from 'react';

import { Campo } from '@/compartido/ui/campo';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { textoDinero } from '@/compartido/ui/dinero-escrito';

import {
  escribirParte,
  iguales,
  partesIguales,
  type Porcentajes,
  todoEn,
} from '../dominio/cuentas';
import { nombreCuenta, textoQuienPaga } from './textos-cuentas';

const numeros = (hasta: number) => Array.from({ length: hasta }, (_, i) => i + 1);

/** Quién paga un cargo: una cuenta, todas por igual o cada una su porcentaje. */
export function CampoReparto({
  que,
  monto,
  porcentajes,
  cuantas,
  alCambiar,
}: {
  readonly que: string;
  readonly monto: Dinero;
  readonly porcentajes: Porcentajes;
  readonly cuantas: number;
  readonly alCambiar: (porcentajes: Porcentajes) => void;
}) {
  const [aMano, setAMano] = useState(false);
  const unica = numeros(cuantas).find((n) => iguales(porcentajes, todoEn(n)));
  const elegida = aMano
    ? 'porcentaje'
    : unica
      ? String(unica)
      : iguales(porcentajes, partesIguales(cuantas))
        ? 'iguales'
        : 'porcentaje';
  const varias = elegida === 'iguales' || elegida === 'porcentaje';
  return (
    <div className="space-y-3">
      <CampoSeleccion
        etiqueta={`${que}, ${textoDinero(monto)}`}
        value={elegida}
        ayuda={varias ? `${textoQuienPaga(monto, porcentajes)}.` : undefined}
        opciones={[
          ...numeros(cuantas).map((n) => ({
            valor: String(n),
            texto: nombreCuenta(n),
          })),
          { valor: 'iguales', texto: cuantas === 2 ? 'Por mitades' : 'Por partes iguales' },
          { valor: 'porcentaje', texto: 'Por porcentaje' },
        ]}
        onChange={({ target: { value } }) => {
          setAMano(value === 'porcentaje');
          // De una sola se parte por igual: «100 y 0» no diría qué escribir.
          if (value === 'porcentaje') {
            if (unica) alCambiar(partesIguales(cuantas));
            return;
          }
          alCambiar(value === 'iguales' ? partesIguales(cuantas) : todoEn(Number(value)));
        }}
      />
      {elegida === 'porcentaje' ? (
        <PorcentajesAMano {...{ que, porcentajes, cuantas, alCambiar }} />
      ) : null}
    </div>
  );
}

/** Se escriben todos menos el último, que paga el resto: así siempre suman 100. */
function PorcentajesAMano({
  que,
  porcentajes,
  cuantas,
  alCambiar,
}: Omit<Parameters<typeof CampoReparto>[0], 'monto'>) {
  const [escritos, setEscritos] = useState(() =>
    numeros(cuantas - 1).map((n) => String(porcentajes[n - 1] ?? 0)),
  );
  const suma = escritos.reduce((total, e) => total + Number(e || '0'), 0);
  return (
    <fieldset className="grid gap-3 border-l-2 border-borde pl-3 min-[22rem]:grid-cols-2">
      <legend className="sr-only">Porcentajes de {que}</legend>
      {escritos.map((escrito, i) => (
        <Campo
          key={nombreCuenta(i + 1)}
          etiqueta={`${nombreCuenta(i + 1)} (%)`}
          inputMode="numeric"
          autoComplete="off"
          value={escrito}
          // Trae un número: teclear lo reemplaza en vez de agregarle cifras.
          onFocus={({ target }) => {
            target.select();
          }}
          onChange={({ target }) => {
            const nuevos = escribirParte(escritos, i, target.value);
            setEscritos(nuevos);
            const partes = nuevos.map(Number);
            alCambiar([...partes, 100 - partes.reduce((total, p) => total + p, 0)]);
          }}
        />
      ))}
      <p className="self-end pb-2 text-detalle text-texto-suave">
        La {nombreCuenta(cuantas)} paga el resto: {100 - suma} %.
      </p>
    </fieldset>
  );
}
