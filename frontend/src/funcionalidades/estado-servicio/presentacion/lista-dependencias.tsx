import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

import type { DependenciaServicio } from '../dominio/estado-servicio';
import { presentacionDependencia } from './textos-estado-servicio';

export function ListaDependencias({
  dependencias,
}: {
  readonly dependencias: readonly DependenciaServicio[];
}) {
  if (dependencias.length === 0) {
    return <p className="text-tinta-suave">El servicio no reporta dependencias.</p>;
  }
  return (
    <ul className="divide-y divide-arena-200" aria-label="Dependencias del servicio">
      {dependencias.map(({ nombre, estado }) => {
        const { tono, texto } = presentacionDependencia[estado];
        return (
          <li key={nombre} className="flex items-center justify-between gap-4 py-2">
            <span className="font-medium">{nombre}</span>
            <InsigniaEstado tono={tono}>{texto}</InsigniaEstado>
          </li>
        );
      })}
    </ul>
  );
}
