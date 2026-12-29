import { useState } from 'react';

import { Boton } from '@/compartido/ui/boton';
import type { TextosElegir } from '@/funcionalidades/huespedes';

import type { HuespedDeReserva } from '../../dominio/borrador';
import { SeccionHuesped } from '../seccion-huesped';
import type { EnlacesDeHuesped } from './por-llegar';

const SIN_QUE_ANOTAR = () => undefined;
const AL_COMPLETAR: TextosElegir = {
  sinDatos: 'Sin datos del huésped',
  buscar: 'Agregar al huésped',
  alConfirmar: 'Si después los autoriza, agrégalos aquí.',
};

/** Se alojó sin decir quién era. Elegirlo todavía no lo guarda: se ve antes a quién se eligió. */
export function FaltaElHuesped({
  enviando,
  alGuardar,
  ...enlaces
}: EnlacesDeHuesped & {
  readonly enviando: boolean;
  readonly alGuardar: (huesped: HuespedDeReserva) => void;
}) {
  const [elegido, setElegido] = useState<{
    readonly huesped: HuespedDeReserva | null;
    readonly sinDatos: boolean;
  }>({ huesped: null, sinDatos: true });
  const { huesped } = elegido;
  return (
    <SeccionHuesped
      {...enlaces}
      titulo="Falta registrar al huésped"
      textos={AL_COMPLETAR}
      elegido={elegido}
      error={undefined}
      alElegir={setElegido}
      alRegistrar={SIN_QUE_ANOTAR}
      pie={
        huesped ? (
          <Boton
            cargando={enviando}
            onClick={() => {
              alGuardar(huesped);
            }}
          >
            {enviando ? 'Guardando…' : 'Guardar'}
          </Boton>
        ) : null
      }
    />
  );
}
