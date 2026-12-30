import { Link, Navigate } from '@tanstack/react-router';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { Esqueleto } from '@/compartido/ui/esqueleto';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { Icono, type NombreIcono } from '@/compartido/ui/iconos';
import { AvisoErrorAcceso, useAcceso } from '@/funcionalidades/acceso';
import { useSoporte } from '@/funcionalidades/soporte';

import { CajaInicio } from '../menu/caja-inicio';
import { CierreInicio } from '../menu/cierre-inicio';

const POR_DONDE_EMPEZAR = [
  {
    problema: 'Un problema con una reserva',
    pantalla: 'Reservas',
    ruta: '/reservas',
    icono: 'campana',
  },
  {
    problema: 'No puede vender una habitación',
    pantalla: 'Calendario',
    ruta: '/calendario',
    icono: 'calendario',
  },
  { problema: 'La caja no cuadra', pantalla: 'Caja', ruta: '/caja', icono: 'caja' },
  {
    problema: 'No puede cerrar el día',
    pantalla: 'Cierre del día',
    ruta: '/cierre-dia',
    icono: 'luna',
  },
] as const satisfies readonly {
  problema: string;
  pantalla: string;
  ruta: string;
  icono: NombreIcono;
}[];

/** El hotel no tiene ninguna sede activa: no hay nada que leer de él. */
export function SinSedesQueMirar() {
  const { terminar } = useSoporte();
  return (
    <EstadoVacio
      nivel={1}
      icono="sede"
      titulo="Este hotel no tiene sedes activas"
      descripcion="No hay nada que mirar por ahora."
      accion={
        <Boton
          variante="secundario"
          onClick={() => {
            terminar('salio');
          }}
        >
          Volver a la consola
        </Boton>
      }
    />
  );
}

/** Inicio mientras se mira un hotel (#118): por dónde empezar según lo que contó. */
export function InicioSoporte({ hotel }: { readonly hotel: string }) {
  const acceso = useAcceso();
  if (acceso.estado === 'error') return <AvisoErrorAcceso estado={acceso} />;
  if (acceso.estado !== 'listo') return <Esqueleto className="h-40 max-w-2xl" />;
  if (acceso.acceso.sedes.length === 0) return <SinSedesQueMirar />;
  if (!acceso.sede) return <Navigate to="/sede" replace />;
  return (
    <>
      <EncabezadoPagina
        antetitulo="Soporte"
        titulo={hotel}
        descripcion="Ves sus mismas pantallas. Los botones salen, pero no guardan nada."
      />
      <Aviso tono="info" titulo="No ves a los huéspedes">
        Guíate por el número de reserva. «Sin datos del huésped» aquí no quiere decir que falten.
      </Aviso>
      <section aria-labelledby="titulo-soporte" className="space-y-4">
        <h2 id="titulo-soporte" className="font-titulo text-subtitulo font-semibold">
          ¿Qué te contó el hotel?
        </h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {POR_DONDE_EMPEZAR.map(({ problema, pantalla, ruta, icono }) => (
            <li key={ruta}>
              <Link
                to={ruta}
                className="flex h-full min-h-16 items-center gap-4 rounded-tarjeta border border-borde bg-superficie p-4 font-semibold shadow-reposo transition-[border-color,box-shadow] duration-150 hover:border-primario hover:shadow-elevada"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-superficie-alterna text-primario">
                  <Icono nombre={icono} className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  {problema}
                  <span className="block text-detalle font-normal text-texto-suave">
                    Ver {pantalla}
                  </span>
                </span>
                <Icono nombre="flecha" className="shrink-0 text-texto-suave" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <CajaInicio />
      <CierreInicio />
    </>
  );
}
