import { Icono } from '@/compartido/ui/iconos';

import { useAcceso } from './use-acceso';

/**
 * En la barra de arriba, solo para quien entra a más de una sede: muestra en cuál trabaja y lleva a cambiarla.
 * Quien tiene una sola nunca lo ve. En el celular el nombre se acorta, pero siempre se ve: lo que se hace queda en esa sede.
 */
export function SelectorSede({ alCambiar }: { readonly alCambiar: () => void }) {
  const estado = useAcceso();
  if (estado.estado !== 'listo' || estado.acceso.sedes.length < 2) return null;
  const nombre = estado.sede?.nombre;
  return (
    <button
      type="button"
      onClick={alCambiar}
      aria-label={nombre ? `Cambiar de sede. Sede actual: ${nombre}` : 'Elegir sede'}
      className="inline-flex min-h-(--altura-control) min-w-0 max-w-44 items-center gap-2 sm:max-w-48 rounded-control px-2 font-semibold text-texto transition-colors hover:bg-superficie-alterna"
    >
      <Icono nombre="sede" className="shrink-0 text-primario" />
      <span className="truncate">{nombre ?? 'Elegir sede'}</span>
      <Icono nombre="abajo" className="shrink-0 text-texto-suave max-sm:hidden" />
    </button>
  );
}
