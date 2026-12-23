import { DialogoBusqueda } from '@/compartido/ui/dialogo-busqueda';
import { type EstadoAcceso, useAcceso } from '@/funcionalidades/acceso';
import { useSesion } from '@/funcionalidades/sesion';

import type { EntradaVisible } from '../menu/armar-menu';
import { CargandoResultados } from './grupo-resultados';
import { Resultados } from './resultados';
import { SinResultados } from './sin-resultados';
import { textosDe } from './textos-buscador';
import { type SedeBuscada, useBusquedaGlobal } from './use-busqueda-global';

const sedeDe = (acceso: EstadoAcceso): SedeBuscada =>
  acceso.estado === 'listo' && acceso.sede
    ? {
        sedeId: acceso.sede.sedeId,
        nombre: acceso.acceso.sedes.length > 1 ? acceso.sede.nombre : null,
      }
    : { sedeId: '', nombre: null };

export interface PropiedadesBuscador {
  /** Las pantallas de su menú donde hay algo que buscar. */
  readonly menu: readonly EntradaVisible[];
  readonly alCerrar: () => void;
}

/** El buscador de toda la app (#84): huésped, reserva o habitación, según lo que cada quien puede ver. */
export function Buscador({ menu, alCerrar }: PropiedadesBuscador) {
  const acceso = useAcceso();
  const { sesion } = useSesion();
  const conPin = sesion.estado === 'activa' && sesion.perfil.conPin;
  const sede = sedeDe(acceso);
  const puede = (ruta: string) => menu.some((entrada) => entrada.ruta === ruta);
  const pideContrasena = menu.some((e) => e.ruta === '/huespedes' && e.pideContrasena);
  const b = useBusquedaGlobal({ sedeId: sede.sedeId, conPin, puede });
  return (
    <DialogoBusqueda
      alCerrar={alCerrar}
      titulo="Buscar"
      {...textosDe(puede, conPin)}
      texto={b.texto}
      alEscribir={b.setTexto}
      vigente={b.alDia && b.situacion !== 'buscando'}
      alBuscarYa={b.asentar}
      anuncio={b.anuncio}
    >
      {b.situacion === 'buscando' ? <CargandoResultados /> : null}
      {b.situacion === 'resultados' ? (
        <Resultados busqueda={b} sede={sede} pideContrasena={pideContrasena} alElegir={alCerrar} />
      ) : null}
      <SinResultados
        situacion={b.situacion}
        texto={b.buscado}
        conPin={conPin}
        sede={sede.nombre}
        puede={puede}
        reintentar={b.reintentar}
        alCerrar={alCerrar}
      />
    </DialogoBusqueda>
  );
}
