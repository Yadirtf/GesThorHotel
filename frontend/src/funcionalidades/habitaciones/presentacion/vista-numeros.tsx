import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { CasillaFicha, RejillaFichas } from '@/compartido/ui/rejilla-fichas';

import { textoHabitaciones } from './textos-inventario';
import type { NumeroVista } from './use-agregar';

/** Las habitaciones del rango antes de crearlas: se quita la que no existe (la 113) con un toque. */
export function VistaNumeros({
  numeros,
  conError,
  alAlternar,
}: {
  readonly numeros: readonly NumeroVista[];
  readonly conError: boolean;
  readonly alAlternar: (numero: string) => void;
}) {
  const elegidas = numeros.filter((n) => n.elegida).length;
  const existentes = numeros.filter((n) => n.existe).length;
  return (
    <>
      <p role="status" className="text-detalle text-texto-suave">
        {numeros.length === 0
          ? conError
            ? 'Corrige el rango para ver las habitaciones.'
            : 'Aquí verás las habitaciones antes de agregarlas.'
          : `Se ${elegidas === 1 ? 'agregará' : 'agregarán'} ${textoHabitaciones(elegidas)}.${
              existentes > 0
                ? ` ${existentes === 1 ? '1 ya existe' : `${existentes} ya existen`} y no se ${existentes === 1 ? 'toca' : 'tocan'}.`
                : ''
            }`}
      </p>
      {numeros.length > 1 || existentes > 0 ? (
        <GrupoCampos titulo="Quita las que no existan en tu hotel">
          <RejillaFichas
            etiqueta="Habitaciones por agregar"
            className="grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-2"
          >
            {numeros.map(({ numero, existe, elegida }) => (
              <CasillaFicha
                key={numero}
                etiqueta={existe ? `${numero} ya existe` : numero}
                checked={elegida}
                disabled={existe}
                onChange={() => {
                  alAlternar(numero);
                }}
              />
            ))}
          </RejillaFichas>
        </GrupoCampos>
      ) : null}
    </>
  );
}
