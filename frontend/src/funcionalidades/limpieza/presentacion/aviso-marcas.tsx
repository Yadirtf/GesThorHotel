import type { ComponentProps } from 'react';

import { BarraAviso } from '@/compartido/ui/barra-aviso';

import type { CambioEstado } from '../dominio/estado-limpieza';
import type { MisTareas } from '../dominio/reparto';
import {
  textoLlegaron,
  textoNoQuedo,
  textoRechazo,
  textoTermino,
  textoTerminoSinEnviar,
} from './textos-envio';
import { textoAviso } from './textos-limpieza';
import { type Marcado, porContar } from './use-marcar';

const boton = (texto: string, alTocar: () => void) => ({ accion: { texto, alTocar } });

/** Cómo le fue a lo marcado: primero lo que no se guardó, luego lo que no se aplicó y al final lo que salió bien. */
export function AvisoMarcas({
  marcado,
  datos,
  alReintentar,
  alDeshacer,
  alCerrar,
}: {
  readonly marcado: Marcado;
  /** Como está en la API, no como la dejó quien limpia; null si no se pudo leer. */
  readonly datos: MisTareas | null;
  readonly alReintentar: () => void;
  readonly alDeshacer: (cambio: CambioEstado) => void;
  readonly alCerrar: () => void;
}) {
  const { sinGuardar, rechazadas, ultimo, llegaron, guardando } = marcado;
  if (sinGuardar.length > 0) {
    return (
      <BarraAviso
        texto={textoNoQuedo(sinGuardar.map((c) => c.numero))}
        tono="peligro"
        {...boton('Reintentar', alReintentar)}
        alCerrar={alCerrar}
      />
    );
  }
  if (rechazadas.length > 0) {
    return <BarraAviso {...queNoSeAplico(rechazadas, datos)} {...boton('Entendido', alCerrar)} />;
  }
  const hecho = ultimo?.tipo === 'hecho' ? ultimo.cambio : null;
  const deshacer = (texto: string) =>
    hecho
      ? boton(texto, () => {
          alDeshacer(hecho);
        })
      : {};
  // Lo que acaba de salir es más nuevo que lo último que marcó.
  if (llegaron.length > 0) {
    return (
      <BarraAviso
        texto={textoLlegaron(llegaron)}
        tono="exito"
        {...deshacer(`Deshacer la ${hecho?.numero ?? ''}`)}
        alCerrar={alCerrar}
      />
    );
  }
  if (ultimo) {
    return (
      <BarraAviso {...comoQuedo(marcado, ultimo)} {...deshacer('Deshacer')} alCerrar={alCerrar} />
    );
  }
  return <BarraAviso texto={guardando ? `Guardando la ${guardando.numero}…` : null} />;
}

function comoQuedo(
  { corte, pendientes, faltan, lista }: Marcado,
  ultimo: NonNullable<Marcado['ultimo']>,
): Pick<ComponentProps<typeof BarraAviso>, 'texto' | 'tono'> {
  const texto = textoAviso(ultimo);
  if (!('cambio' in ultimo)) return { texto, tono: 'advertencia' };
  const { habitacionId } = ultimo.cambio;
  const falta = lista.tareas.some((t) => t.estado === 'sucia');
  if (corte === null || !pendientes.some((m) => m.habitacionId === habitacionId)) {
    return { texto: falta ? texto : textoTermino(texto), tono: 'exito' };
  }
  return falta
    ? { texto: `${texto}. Falta enviarla.`, tono: 'info' }
    : { texto: textoTerminoSinEnviar(faltan), tono: 'advertencia' };
}

function queNoSeAplico(
  rechazadas: Marcado['rechazadas'],
  datos: MisTareas | null,
): Pick<ComponentProps<typeof BarraAviso>, 'texto' | 'tono'> {
  const contadas = porContar(rechazadas);
  const ahora = datos?.tareas.find((t) => t.habitacionId === contadas[0]?.habitacionId);
  const quedan = rechazadas.length - contadas.length;
  const mas =
    quedan === 0 ? '' : ` ${quedan === 1 ? 'Falta 1 aviso' : `Faltan ${quedan} avisos`} más.`;
  return { texto: `${textoRechazo(contadas, ahora?.estado ?? null)}${mas}`, tono: 'advertencia' };
}
