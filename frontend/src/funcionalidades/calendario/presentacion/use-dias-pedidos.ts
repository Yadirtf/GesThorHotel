import { fechaEn } from '@gesthor/dominio';

import { useMedio } from '@/compartido/ui/use-medio';

import { inicioDe, type Modo, ventanaDe, type VistaCalendario } from '../dominio/ventana';
import type { PropiedadesPaginaCalendario } from './pagina-calendario';
import { useCalendario } from './use-calendario';

/** Cuántos días caben: en el celular uno; la cuadrícula necesita ancho para que se lean los nombres. */
function useModo({ ver }: VistaCalendario, guiado: boolean) {
  const ancha = useMedio('(min-width: 48rem)');
  const muyAncha = useMedio('(min-width: 80rem)');
  const cuadricula: Modo = muyAncha && !guiado ? 'dos-semanas' : 'semana';
  return { ancha, modo: !ancha || ver === 'dia' ? ('dia' as const) : cuadricula };
}

/** Los días que tocan según la dirección, la pantalla y quién mira, con lo último que se leyó de ellos. */
export function useDiasPedidos({
  sede: { sedeId },
  vista,
  conPin,
  guiado,
}: Pick<PropiedadesPaginaCalendario, 'sede' | 'vista' | 'conPin' | 'guiado'>) {
  const { ancha, modo } = useModo(vista, guiado);
  // Hasta que la API diga qué día es en el hotel, el de Colombia.
  const hoyLocal = fechaEn(new Date(), 'America/Bogota');
  const pedida = ventanaDe(vista.desde ?? inicioDe(hoyLocal, modo), hoyLocal, modo, conPin);
  const enVivo = useCalendario(sedeId, pedida.desde, pedida.noches);
  const { calendario = null, error = null } = enVivo.lectura ?? {};
  const hoy = calendario?.hoy ?? hoyLocal;
  const ventana = ventanaDe(vista.desde ?? inicioDe(hoy, modo), hoy, modo, conPin);
  return {
    ...{ ancha, modo, ventana, hoy, enVivo },
    /** Se pidieron otros días y no llegaron: los que se ven son los de antes. */
    deOtrosDias: error !== null && calendario !== null && calendario.desde !== ventana.desde,
  };
}
