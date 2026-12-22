import { Link } from '@tanstack/react-router';

import { ETIQUETA_ROL } from '@/compartido/dominio/roles';
import { Esqueleto } from '@/compartido/ui/esqueleto';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Icono } from '@/compartido/ui/iconos';
import { AvisoErrorAcceso, useAcceso, type SedeAcceso } from '@/funcionalidades/acceso';

import { clasesEnlaceBoton } from '../componentes/enlace-boton';
import { atajosDe } from './armar-menu';
import { useMenu } from './use-menu';

function Atajos({ sede }: { readonly sede: SedeAcceso }) {
  const menu = useMenu();
  if (menu.length === 0) {
    return (
      <p className="text-texto-suave">
        Por ahora no hay opciones para {ETIQUETA_ROL[sede.rol]} en {sede.nombre}. Si necesitas algo,
        habla con quien administra tu hotel.
      </p>
    );
  }
  const atajos = atajosDe(menu);
  if (atajos.length === 0) return null;
  return (
    <section aria-labelledby="titulo-atajos" className="space-y-4">
      <h2 id="titulo-atajos" className="font-titulo text-subtitulo font-semibold">
        ¿Qué vas a hacer en {sede.nombre}?
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {atajos.map(({ ruta, texto, icono, pideContrasena }) => (
          <li key={ruta}>
            <Link
              to={ruta}
              className="flex h-full min-h-16 items-center gap-4 rounded-tarjeta border border-borde bg-superficie p-4 font-semibold shadow-reposo transition-[border-color,box-shadow] duration-150 hover:border-primario hover:shadow-elevada"
            >
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-alterna text-primario">
                <Icono nombre={icono} className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                {texto}
                {pideContrasena ? (
                  <span className="block text-sm font-normal text-texto-suave">
                    Pide tu contraseña
                  </span>
                ) : null}
              </span>
              <Icono
                nombre={pideContrasena ? 'candado' : 'flecha'}
                className="shrink-0 text-texto-suave"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** En Inicio: lo que más se hace en la sede donde se trabaja, según el rol y los módulos (#68). */
export function AtajosInicio() {
  const estado = useAcceso();
  switch (estado.estado) {
    case 'sin-sesion':
      return null;
    case 'cargando':
      return <Esqueleto className="h-40" />;
    case 'error':
      return <AvisoErrorAcceso estado={estado} />;
    case 'listo':
      if (estado.sede) return <Atajos sede={estado.sede} />;
      return estado.acceso.sedes.length === 0 ? (
        <EstadoVacio
          icono="sede"
          titulo="Aún no tienes una sede asignada"
          descripcion="Pide a quien administra tu hotel que te dé un rol en la sede donde trabajas."
        />
      ) : (
        <EstadoVacio
          icono="sede"
          titulo="Elige en qué sede vas a trabajar"
          descripcion="Lo que hagas quedará en esa sede."
          accion={
            <Link to="/sede" className={clasesEnlaceBoton}>
              Elegir sede
            </Link>
          }
        />
      );
  }
}
