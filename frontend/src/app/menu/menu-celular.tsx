import { useState, type ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { HojaInferior } from '@/compartido/ui/hoja-inferior';
import { Icono } from '@/compartido/ui/iconos';
import { useAcceso } from '@/funcionalidades/acceso';

import { SelectorDensidad } from '../preferencias/selector-densidad';
import { SelectorTema } from '../preferencias/selector-tema';
import type { EntradaVisible } from './armar-menu';
import { ListaMenu } from './lista-menu';

export interface PropiedadesMenuCelular {
  readonly menu: readonly EntradaVisible[];
  readonly alNavegar: () => void;
  /** Tu cuenta y Salir. Recibe cómo cerrar la hoja al ir a otra pantalla. */
  readonly cuenta: (cerrar: () => void) => ReactNode;
}

/** «Menú» en la barra del celular: la hoja con las opciones, las preferencias, Tu cuenta y Salir. */
export function MenuCelular({ menu, alNavegar, cuenta }: PropiedadesMenuCelular) {
  const [abierto, setAbierto] = useState(false);
  const acceso = useAcceso();
  const cerrar = () => {
    setAbierto(false);
  };
  return (
    <div className="shrink-0 lg:hidden">
      <Boton
        variante="secundario"
        className="px-3"
        aria-haspopup="dialog"
        onClick={() => {
          setAbierto(true);
        }}
      >
        <Icono nombre="menu" />
        Menú
      </Boton>
      <HojaInferior abierto={abierto} alCerrar={cerrar} titulo="Menú">
        <ListaMenu
          menu={menu}
          alNavegar={() => {
            alNavegar();
            cerrar();
          }}
        />
        {acceso.estado === 'error' ? (
          <Aviso tono="peligro" titulo="No pudimos cargar tu menú">
            <Boton variante="secundario" className="mt-2" onClick={acceso.reintentar}>
              Reintentar
            </Boton>
          </Aviso>
        ) : null}
        <div className="space-y-1 border-t border-borde pt-3">
          <SelectorTema conTexto />
          <SelectorDensidad conTexto />
        </div>
        <div className="border-t border-borde pt-3">{cuenta(cerrar)}</div>
      </HojaInferior>
    </div>
  );
}
