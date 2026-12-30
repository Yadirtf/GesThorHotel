import { useAcceso } from '@/funcionalidades/acceso';
import { useSesion } from '@/funcionalidades/sesion';

import { armarMenu, soloSuLista } from '../menu/armar-menu';
import { entradasRegistradas } from '../menu/entradas-registradas';
import { useListaPropia } from './use-lista-propia';

/**
 * Quien solo limpia lo suyo no necesita Inicio: su lista es su Inicio (#116). Mientras no se sepa quién es, vale la
 * lista guardada en su celular; `undefined` si todavía no se sabe nada.
 */
export function useSoloSuLista(): boolean | undefined {
  const { sesion } = useSesion();
  const acceso = useAcceso();
  const guardada = useListaPropia();
  if (sesion.estado === 'anonima' && sesion.sinComprobar === undefined) return false;
  if (sesion.estado === 'activa' && acceso.estado === 'listo') {
    // Sin elegir sede aún: si en todas solo limpia, tampoco necesita pasar por Inicio.
    const sedes = acceso.sede ? [acceso.sede] : acceso.acceso.sedes;
    return sedes.length > 0 && sedes.every((s) => soloSuLista(armarMenu(entradasRegistradas, s)));
  }
  return guardada ? true : undefined;
}
