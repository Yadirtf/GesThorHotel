import { type Fecha, sumarDias } from '@gesthor/dominio';

import { Campo } from '@/compartido/ui/campo';
import { Contador } from '@/compartido/ui/contador';
import { FilaCampos, SeccionFormulario } from '@/compartido/ui/seccion-formulario';

import type { Borrador, ErroresBorrador } from '../dominio/borrador';
import {
  leerEstadia,
  MAXIMO_DIAS_DE_ANTICIPACION,
  MAXIMO_NOCHES,
  MAXIMO_PERSONAS,
  primeraEntrada,
} from '../dominio/estadia';
import { textoEstadia } from '../dominio/textos-reserva';
import { useFechasEscritas } from './use-fechas-escritas';

/** Con teclado se empieza a escribir de una vez; en el celular abriría el calendario sin pedirlo. */
const conRaton = () =>
  typeof globalThis.matchMedia === 'function' && globalThis.matchMedia('(pointer: fine)').matches;

interface PropiedadesSeccionFechas {
  readonly borrador: Borrador;
  readonly errores: ErroresBorrador;
  readonly hoy: Fecha;
  readonly alCambiar: (cambio: Partial<Borrador>) => void;
  readonly alSalir: () => void;
}

export function SeccionFechas({
  borrador,
  errores,
  hoy,
  alCambiar,
  alSalir,
}: PropiedadesSeccionFechas) {
  const { entrada, salida, personas } = borrador;
  const estadia = leerEstadia(borrador, hoy);
  const { conEntrada, conSalida } = useFechasEscritas(borrador);
  const ultimaEntrada = sumarDias(hoy, MAXIMO_DIAS_DE_ANTICIPACION);
  return (
    <SeccionFormulario titulo="¿Cuándo y cuántos?">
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
      <Contador
        etiqueta="Personas"
        cantidad={personas}
        minimo={1}
        maximo={MAXIMO_PERSONAS}
        alCambiar={(cuantas) => {
          alCambiar({ personas: cuantas });
        }}
      />
    </SeccionFormulario>
  );
}
