import type { KeyboardEvent } from 'react';

import { Boton } from '@/compartido/ui/boton';
import { Campo } from '@/compartido/ui/campo';
import { CampoDinero } from '@/compartido/ui/campo-dinero';
import { conMiles } from '@/compartido/ui/dinero-escrito';

import { BILLETES, type BilletesContados, cuantosDe, sumaDe } from '../dominio/billetes';
import { Plegable } from '@/compartido/ui/plegable';

/** Enter aquí es «ya conté estos», no «cierra la caja». */
const sinEnviar = (evento: KeyboardEvent) => {
  if (evento.key === 'Enter') evento.preventDefault();
};

/** Ayuda para no sumar a mano: llena el efectivo. No se guarda. */
export function ContarBilletes({
  billetes,
  efectivo,
  alContar,
  alUsar,
}: {
  readonly billetes: BilletesContados;
  /** Lo que dice el campo: pudo escribirse a mano. */
  readonly efectivo: string;
  readonly alContar: (nuevos: BilletesContados) => void;
  readonly alUsar: (cifras: string) => void;
}) {
  const suma = sumaDe(billetes);
  return (
    <Plegable resumen="Contar por billetes" yaAbierto={suma !== ''}>
      <div className="space-y-4">
        <p className="text-texto-suave">Escribe cuántos hay de cada uno y los sumamos arriba.</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-4">
          {BILLETES.map((billete) => (
            <Campo
              key={billete}
              etiqueta={`De $\u00a0${conMiles(billete)}`}
              inputMode="numeric"
              autoComplete="off"
              onKeyDown={sinEnviar}
              value={billetes.cuantos[billete] ?? ''}
              onChange={({ target }) => {
                const cuantos = { ...billetes.cuantos, [billete]: cuantosDe(target.value) };
                alContar({ ...billetes, cuantos });
              }}
            />
          ))}
        </div>
        <CampoDinero
          etiqueta="Monedas y billetes de $ 1.000"
          ayuda="Cuánto suman, no cuántas son."
          onKeyDown={sinEnviar}
          cifras={billetes.monedas}
          alCambiar={(monedas) => {
            alContar({ ...billetes, monedas });
          }}
        />
        {suma !== '' && suma !== efectivo ? (
          <div className="flex flex-wrap items-center gap-3">
            <p>Suman $&nbsp;{conMiles(suma)}, distinto de lo que escribiste arriba.</p>
            <Boton
              variante="secundario"
              onClick={() => {
                alUsar(suma);
              }}
            >
              Usar esta suma
            </Boton>
          </div>
        ) : null}
      </div>
    </Plegable>
  );
}
