import { useEffect } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import type { ListaGuardada } from '../dominio/lista-guardada';
import { ConLista } from './pagina-mis-tareas';
import { useCola } from './use-cola';

export interface PropiedadesPaginaSinSenal {
  /** La de este celular; undefined mientras se lee. */
  readonly lista: ListaGuardada | null | undefined;
  /** `comprobando`: puede que responda ya. `servicio`: hay señal, pero no respondemos. */
  readonly motivo: 'comprobando' | 'sin-senal' | 'servicio';
}

const nada = () => undefined;
const sinRefrescar = () => Promise.resolve();

/** Limpieza al abrir la app sin señal (#104): la lista de hoy se marca igual y sale al recuperar la sesión de quien es. */
export function PaginaSinSenal({ lista, motivo }: PropiedadesPaginaSinSenal) {
  if (lista) return <ListaSinSenal {...lista} servicio={motivo === 'servicio'} />;
  if (lista === undefined || motivo === 'comprobando') {
    return <CargandoFichas etiqueta="Cargando la limpieza" />;
  }
  return (
    <EstadoVacio
      nivel={1}
      icono="reloj"
      titulo="No pudimos abrir Limpieza"
      descripcion={
        motivo === 'servicio'
          ? 'Tenemos un problema de nuestro lado. Lo seguimos intentando solos.'
          : 'Busca señal y se abre sola. Si limpias, después puedes seguir sin señal con tu lista del día.'
      }
    />
  );
}

function ListaSinSenal({
  sede,
  sedeId,
  miembroId,
  leidaEn,
  datos,
  servicio,
}: ListaGuardada & { readonly servicio: boolean }) {
  const { cola } = useCola();
  useEffect(() => {
    cola.sinSesion(servicio ? 'servicio' : 'sin-conexion');
    void cola.cargar();
  }, [cola, servicio]);
  return (
    <ConLista
      antetitulo={`${sede} · Hoy`}
      quien={{ sedeId, miembroId }}
      datos={datos}
      lectura={{
        leidoEn: leidaEn,
        fallo: servicio ? 'otro' : 'sin-conexion',
        cargando: false,
        enPausa: false,
        refrescar: sinRefrescar,
        sinSesion: true,
      }}
      alPendiente={nada}
    />
  );
}
