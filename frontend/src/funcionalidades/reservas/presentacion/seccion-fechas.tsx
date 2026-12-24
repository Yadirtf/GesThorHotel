import { type Fecha, sumarDias } from '@gesthor/dominio';
import type { ReactNode } from 'react';

import { Campo } from '@/compartido/ui/campo';
import { FilaCampos, SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import {
  type ErroresFechas,
  type FechasEscritas,
  leerEstadia,
  MAXIMO_DIAS_DE_ANTICIPACION,
  MAXIMO_NOCHES,
  primeraEntrada,
} from '../dominio/estadia';
import { textoEstadia } from '../dominio/textos-reserva';
import { useFechasEscritas } from './use-fechas-escritas';

/** Con teclado se empieza a escribir de una vez; en el celular abriría el calendario sin pedirlo. */
const conRaton = () =>
  typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(pointer: fine)').matches;

interface PropiedadesSeccionFechas {
  readonly titulo: string;
  readonly escritas: FechasEscritas;
  readonly errores: ErroresFechas;
  readonly hoy: Fecha;
  readonly alCambiar: (cambio: Partial<FechasEscritas>) => void;
  readonly alSalir: () => void;
  readonly children?: ReactNode;
}

export function SeccionFechas({
  titulo,
  escritas,
  errores,
  hoy,
  alCambiar,
  alSalir,
  children,
}: PropiedadesSeccionFechas) {
  const { entrada, salida } = escritas;
  const estadia = leerEstadia(escritas, hoy);
  const { conEntrada, conSalida } = useFechasEscritas(escritas);
  const ultimaEntrada = sumarDias(hoy, MAXIMO_DIAS_DE_ANTICIPACION);
  return (
    <SeccionFormulario titulo={titulo}>
      <FilaCampos>
        <Campo
          type="date"
          etiqueta="Entrada"
          aria-required
          autoFocus={conRaton()}
          min={primeraEntrada(hoy)}
          max={ultimaEntrada}
          value={entrada}
          error={errores.entrada}
          onBlur={alSalir}
          onChange={(e) => {
            alCambiar(conEntrada(e.target.value));
          }}
        />
        <Campo
          type="date"
          etiqueta="Salida"
          aria-required
          min={estadia ? sumarDias(estadia.entrada, 1) : hoy}
          max={sumarDias(ultimaEntrada, MAXIMO_NOCHES)}
          value={salida}
          error={errores.salida}
          onBlur={alSalir}
          onChange={(e) => {
            alCambiar(conSalida(e.target.value));
          }}
        />
      </FilaCampos>
      <p aria-live="polite" className="min-h-5 text-detalle text-texto-suave">
        {estadia ? textoEstadia(estadia, hoy) : ''}
      </p>
      {children}
    </SeccionFormulario>
  );
}
