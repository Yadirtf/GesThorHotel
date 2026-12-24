import { type Fecha, sumarDias } from '@gesthor/dominio';
import { type ChangeEvent, useState } from 'react';

import { Campo } from '@/compartido/ui/campo';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';
import { FilaCampos } from '@/compartido/ui/seccion-formulario';

import {
  type HabitacionPosible,
  type Lugar,
  type ReservaPorCambiar,
  validarCambio,
  yaEmpezo,
} from '../dominio/cambio';
import {
  type FechasEscritas,
  MAXIMO_DIAS_DE_ANTICIPACION,
  MAXIMO_NOCHES,
} from '../dominio/estadia';
import { useFechasEscritas } from './use-fechas-escritas';

export type LugarEscrito = FechasEscritas & Pick<Lugar, 'habitacionId'>;

interface PropiedadesCampos {
  readonly escrito: LugarEscrito;
  readonly antes: ReservaPorCambiar['lugar'];
  readonly hoy: Fecha;
  readonly bloqueado: boolean;
  readonly alCambiar: (cambio: Partial<LugarEscrito>) => void;
}

/** Los dos campos de fecha: mover la entrada conserva las noches, y lo que falta se dice al salir del campo. */
function useCamposFecha({ escrito, antes, hoy, bloqueado, alCambiar }: PropiedadesCampos) {
  const fechas = useFechasEscritas(escrito);
  const errores = validarCambio(escrito, antes, hoy);
  // Mientras se teclea, la fecha pasa por valores que aún no son la que se quiere.
  const [saliendo, setSaliendo] = useState(false);
  const comunes = {
    type: 'date',
    'aria-required': true,
    disabled: bloqueado,
    onBlur: () => {
      setSaliendo(true);
    },
  } as const;
  const con = (leer: (valor: string) => Partial<FechasEscritas>) => ({
    onChange: ({ target }: ChangeEvent<HTMLInputElement>) => {
      setSaliendo(false);
      alCambiar(leer(target.value));
    },
  });
  return {
    entrada: {
      ...comunes,
      min: hoy,
      max: sumarDias(hoy, MAXIMO_DIAS_DE_ANTICIPACION),
      value: escrito.entrada,
      error: saliendo ? errores.entrada : undefined,
      ...con(fechas.conEntrada),
    },
    salida: {
      ...comunes,
      min: yaEmpezo(antes, hoy) ? antes.salida : sumarDias(hoy, 1),
      max: sumarDias(hoy, MAXIMO_DIAS_DE_ANTICIPACION + MAXIMO_NOCHES),
      value: escrito.salida,
      error: saliendo ? errores.salida : undefined,
      ...con(fechas.conSalida),
    },
  };
}

/** Habitación y fechas en una sola pregunta: si no cabe en las suyas, se cambia lo otro aquí mismo. */
export function CamposCambio({
  habitaciones,
  ayuda,
  ...resto
}: PropiedadesCampos & {
  readonly habitaciones: readonly HabitacionPosible[];
  readonly ayuda: string | undefined;
}) {
  const { escrito, antes, hoy, bloqueado, alCambiar } = resto;
  const campos = useCamposFecha(resto);
  const salida = <Campo etiqueta="Salida" {...campos.salida} />;
  if (yaEmpezo(antes, hoy)) {
    return (
      <div className="space-y-2">
        <p className="text-texto-suave">
          Ya empezó: se puede quedar más noches en la misma habitación.
        </p>
        {salida}
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <CampoSeleccion
        etiqueta="Habitación"
        opciones={habitaciones.map(({ habitacionId, numero, tipo }) => ({
          valor: habitacionId,
          texto: `${numero}${habitacionId === antes.habitacionId ? ' (la que tiene)' : ''}, ${tipo}`,
        }))}
        value={escrito.habitacionId}
        disabled={bloqueado}
        ayuda={ayuda}
        ayudaViva
        onChange={(e) => {
          alCambiar({ habitacionId: e.target.value });
        }}
      />
      <FilaCampos>
        <Campo etiqueta="Entrada" {...campos.entrada} />
        {salida}
      </FilaCampos>
    </div>
  );
}
