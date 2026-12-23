import type { Fecha } from '@gesthor/dominio';

import { FiltroFichas } from '@/compartido/ui/filtro-fichas';

import { conCambio, type VistaCalendario } from '../dominio/ventana';

export interface PropiedadesOpcionesVista {
  readonly vista: VistaCalendario;
  /** El primer día que se ve. */
  readonly desde: Fecha;
  /** Cabe la cuadrícula: se puede elegir entre ella y un solo día. */
  readonly ancha: boolean;
  /** Hay más de una forma de agrupar. */
  readonly conPisos: boolean;
  readonly alCambiar: (vista: VistaCalendario) => void;
}

/** Cuántos días y en qué orden van las habitaciones, sin cambiar de fecha. */
export function OpcionesVista({
  vista,
  desde,
  ancha,
  conPisos,
  alCambiar,
}: PropiedadesOpcionesVista) {
  const { por, ver } = vista;
  // Al pasar de una forma a otra se sigue en el mismo primer día.
  const enLaMisma = vista.desde ? { desde } : {};
  if (!ancha && !conPisos) return null;
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-3">
      {ancha ? (
        <FiltroFichas
          etiqueta="Cuánto ver"
          opciones={[
            { valor: 'varios', texto: 'Varios días' },
            { valor: 'dia', texto: 'Un día' },
          ]}
          elegida={ver ?? 'varios'}
          alElegir={(valor) => {
            alCambiar(conCambio(vista, { ...enLaMisma, ver: valor === 'dia' ? 'dia' : null }));
          }}
        />
      ) : null}
      {conPisos ? (
        <FiltroFichas
          etiqueta="Agrupar las habitaciones"
          opciones={[
            { valor: 'piso', texto: 'Por piso' },
            { valor: 'tipo', texto: 'Por tipo' },
          ]}
          elegida={por ?? 'piso'}
          alElegir={(valor) => {
            alCambiar(conCambio(vista, { ...enLaMisma, por: valor === 'tipo' ? 'tipo' : null }));
          }}
        />
      ) : null}
    </div>
  );
}
