import { ETIQUETA_ROL } from '@/compartido/dominio/roles';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Icono } from '@/compartido/ui/iconos';

import type { MiAcceso } from '../dominio/acceso';

export interface PropiedadesPaginaElegirSede {
  readonly acceso: MiAcceso;
  readonly actual: string | null;
  readonly alElegir: (sedeId: string) => void;
}

/**
 * «¿En qué sede trabajas hoy?»: un botón grande por sede, con el rol que tiene en ella. Se recuerda en este
 * equipo, así que el personal de una sola sede nunca la ve y el de varias, solo al cambiar.
 */
export function PaginaElegirSede({ acceso, actual, alElegir }: PropiedadesPaginaElegirSede) {
  if (acceso.sedes.length === 0) {
    return (
      <EstadoVacio
        nivel={1}
        icono="sede"
        titulo="Aún no tienes una sede asignada"
        descripcion="Pide a quien administra tu hotel que te dé un rol en la sede donde trabajas."
      />
    );
  }
  return (
    <>
      <EncabezadoPagina
        antetitulo="Sede"
        titulo="¿En qué sede trabajas hoy?"
        descripcion="Lo que hagas quedará en esa sede. Puedes cambiarla cuando quieras desde la barra de arriba."
      />
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2" aria-label="Tus sedes">
        {acceso.sedes.map((sede) => {
          const elegida = sede.sedeId === actual;
          return (
            <li key={sede.sedeId}>
              <button
                type="button"
                aria-current={elegida ? 'true' : undefined}
                onClick={() => {
                  alElegir(sede.sedeId);
                }}
                className="flex w-full items-center gap-4 rounded-tarjeta border border-borde bg-superficie p-(--relleno-tarjeta) text-left shadow-reposo transition-[border-color,box-shadow] duration-150 hover:border-primario hover:shadow-elevada aria-[current=true]:border-primario aria-[current=true]:ring-2 aria-[current=true]:ring-primario/30"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-alterna text-primario">
                  <Icono nombre="sede" className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-titulo text-subtitulo font-semibold">
                    {sede.nombre}
                  </span>
                  <span className="block text-texto-suave">
                    {elegida
                      ? `${ETIQUETA_ROL[sede.rol]} · Aquí trabajas ahora`
                      : ETIQUETA_ROL[sede.rol]}
                  </span>
                </span>
                <Icono nombre="flecha" className="shrink-0 text-texto-suave" />
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
