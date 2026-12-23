import type { ReactNode } from 'react';

import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Aviso } from '@/compartido/ui/aviso';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { temporadaDe } from '../dominio/tarifas';
import { ConTarifas, type TarifasListas } from './con-tarifas';
import { ListaPreciosHoy } from './lista-precios-hoy';
import { type EnlacesPlanes, ListaPlanes } from './lista-planes';
import { type EnlacesTemporadas, ListaTemporadas } from './lista-temporadas';

export interface PropiedadesPaginaTarifas extends EnlacesTemporadas, EnlacesPlanes {
  readonly sede: { readonly sedeId: string; readonly nombre: string };
  /** Lo que se acaba de hacer en otra pantalla (p. ej. «Creaste la temporada Fin de año»). */
  readonly hecho?: string | undefined;
  /** «Poner precios» la primera vez (es la acción principal), «Cambiar precio normal» después. */
  readonly enlacePrecios: (texto: string, principal: boolean) => ReactNode;
  readonly enlaceHabitaciones: ReactNode;
}

/** Cuánto vale hoy cada tipo de habitación y qué temporadas vienen. */
export function PaginaTarifas(propiedades: PropiedadesPaginaTarifas) {
  const { sede, hecho } = propiedades;
  return (
    <ConTarifas sedeId={sede.sedeId} titulo="Tarifas">
      {(listas) => (
        <>
          {hecho ? (
            <ZonaEnfocada>
              <Aviso tono="exito" titulo={hecho} />
            </ZonaEnfocada>
          ) : null}
          <Contenido {...propiedades} {...listas} />
        </>
      )}
    </ConTarifas>
  );
}

function Contenido({
  sede,
  tarifas,
  tipos,
  enlacePrecios,
  enlaceHabitaciones,
  enlaceNuevoPlan,
  enlacePlan,
  ...enlaces
}: PropiedadesPaginaTarifas & TarifasListas) {
  if (tipos.length === 0) {
    return (
      <EstadoVacio
        nivel={1}
        icono="cama"
        titulo="Primero crea tus habitaciones"
        descripcion="El precio se pone por tipo de habitación, y en esta sede todavía no hay ninguno."
        accion={enlaceHabitaciones}
      />
    );
  }
  if ([tarifas.base, tarifas.temporadas, tarifas.planes].every((lista) => lista.length === 0)) {
    return (
      <EstadoVacio
        nivel={1}
        icono="etiqueta"
        titulo={`Pon tus precios en ${sede.nombre}`}
        descripcion="Empieza por el precio normal de cada tipo, el de un día cualquiera. Después agregas las temporadas que valen distinto."
        accion={enlacePrecios('Poner precios', true)}
      />
    );
  }
  const vigente = temporadaDe(tarifas.hoy, tarifas);
  const dia = textoDiaSemana(tarifas.hoy, tarifas.hoy);
  return (
    <>
      <EncabezadoPagina
        antetitulo={sede.nombre}
        titulo="Tarifas"
        descripcion={
          vigente
            ? `Hoy, ${dia}, rige la temporada ${vigente.nombre}.`
            : `Hoy, ${dia}, se cobra el precio normal.`
        }
      />
      <ListaPreciosHoy
        tarifas={tarifas}
        tipos={tipos}
        enlaceCambiar={enlacePrecios('Cambiar precio normal', false)}
      />
      <ListaTemporadas tarifas={tarifas} tipos={tipos} {...enlaces} />
      <ListaPlanes planes={tarifas.planes} {...{ enlaceNuevoPlan, enlacePlan }} />
    </>
  );
}
