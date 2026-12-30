import { Link } from '@tanstack/react-router';

import type { GrupoMenu } from '@/compartido/composicion';
import { Icono, type NombreIcono } from '@/compartido/ui/iconos';
import { InsigniaEstado } from '@/compartido/ui/insignia-estado';

import { type EntradaVisible, soloSuLista } from './armar-menu';

const TITULO_GRUPO: Readonly<Record<GrupoMenu, string | null>> = {
  principal: null,
  sede: 'Tu sede',
  administracion: 'Administración',
};
/** Con pocas opciones, los títulos estorban más de lo que ordenan. */
const MINIMO_CON_TITULOS = 5;

function EnlaceMenu({
  ruta,
  texto,
  icono,
  soloLectura = false,
  pideContrasena = false,
  alNavegar,
}: {
  readonly ruta: string;
  readonly texto: string;
  readonly icono: NombreIcono;
  readonly soloLectura?: boolean;
  readonly pideContrasena?: boolean;
  readonly alNavegar: (() => void) | undefined;
}) {
  return (
    <Link
      to={ruta}
      activeOptions={{ exact: ruta === '/', includeSearch: false }}
      onClick={alNavegar}
      className="flex min-h-(--altura-control) items-center gap-3 rounded-control border-l-3 border-transparent px-3 py-1 text-(length:--texto-control) font-medium text-texto transition-colors duration-150 hover:bg-superficie-alterna aria-[current=page]:border-primario aria-[current=page]:bg-superficie-alterna aria-[current=page]:font-semibold aria-[current=page]:text-primario"
    >
      <Icono nombre={icono} />
      <span className="min-w-0 flex-1">{texto}</span>
      {pideContrasena ? (
        <span title="Pide tu contraseña" className="shrink-0 text-texto-suave">
          <Icono nombre="candado" />
          <span className="sr-only">, pide tu contraseña</span>
        </span>
      ) : soloLectura ? (
        <InsigniaEstado tono="neutro">Solo lectura</InsigniaEstado>
      ) : null}
    </Link>
  );
}

/** Las opciones del menú, iguales en la barra lateral y en la hoja del celular. */
export function ListaMenu({
  menu,
  alNavegar,
}: {
  readonly menu: readonly EntradaVisible[];
  /** En la hoja del celular la cierra, también si se toca la pantalla en la que ya se está. */
  readonly alNavegar?: () => void;
}) {
  const conTitulos = menu.length >= MINIMO_CON_TITULOS;
  return (
    <nav aria-label="Principal">
      <ul className="space-y-1">
        {/* A quien solo ve su lista, Inicio la llevaría a la misma pantalla. */}
        {soloSuLista(menu) ? null : (
          <li>
            <EnlaceMenu ruta="/" texto="Inicio" icono="llave" alNavegar={alNavegar} />
          </li>
        )}
        {menu.map((entrada, i) => {
          const titulo = TITULO_GRUPO[entrada.grupo];
          const abreGrupo = conTitulos && titulo && menu[i - 1]?.grupo !== entrada.grupo;
          return (
            <li key={entrada.ruta}>
              {abreGrupo ? (
                <p className="px-3 pt-4 pb-1 text-sm font-semibold text-texto-suave">{titulo}</p>
              ) : null}
              <EnlaceMenu {...entrada} alNavegar={alNavegar} />
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
