import type { ReactNode } from 'react';

import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import type { AccesoListo } from '@/funcionalidades/acceso';

import { esDe, type ListaGuardada } from '../dominio/lista-guardada';
import type { Quien } from '../dominio/marcas';
import { estaLista, type MisTareas } from '../dominio/reparto';
import { FalloAlCargar } from './fallo-al-cargar';
import { ListaMisTareas } from './mis-tareas';
import { comoSeLeyo } from './como-se-leyo';
import { EstadoEnvio, type LecturaDeLista } from './estado-envio';
import { TarjetaInstalar } from './tarjeta-instalar';
import { useGuardarLista, useListaGuardada } from './use-lista-guardada';
import type { Lectura } from './use-lectura-en-vivo';
import { useColaPropia } from './use-cola';
import { useMarcar } from './use-marcar';
import { useMisTareas } from './use-mis-tareas';

function textoFaltan({ tareas }: MisTareas): string {
  const deHoy = tareas.filter((t) => t.estado !== 'fuera-de-servicio');
  const faltan = deHoy.filter((t) => !estaLista(t)).length;
  if (deHoy.length === 0) return 'Tus habitaciones';
  if (faltan === 0) return deHoy.length === 1 ? 'Ya está lista' : `Listas las ${deHoy.length}`;
  return `Te ${faltan === 1 ? 'falta' : 'faltan'} ${faltan} de ${deHoy.length}`;
}

/** Lo que le toca hoy a quien limpia (#89): nada más, ni las habitaciones de otras personas. */
export function PaginaMisTareas({
  sede,
  miembroId,
  cuenta,
  compartido,
  seguia,
  alPendiente,
}: {
  readonly sede: AccesoListo['sede'];
  readonly miembroId: string;
  readonly cuenta: string;
  /** En la tableta del hotel no se guarda la lista de nadie. */
  readonly compartido: boolean;
  /** Venía marcando en la lista guardada: sigue a la vista hasta leer la de ahora. */
  readonly seguia: boolean;
  readonly alPendiente: (pendiente: boolean) => void;
}) {
  const quien = { sedeId: sede.sedeId, miembroId };
  const enVivo = useMisTareas(quien.sedeId, miembroId);
  const { lectura } = enVivo;
  const guardada = useMientrasTanto(quien, lectura, compartido, seguia);
  const antetitulo = `${sede.nombre} · Hoy`;
  const datos = lectura?.datos ?? guardada?.datos;
  if (datos) {
    // La misma lista antes y después de leerla: nada salta bajo el dedo de quien está marcando.
    return (
      <ConLista
        antetitulo={antetitulo}
        quien={quien}
        datos={datos}
        lectura={{
          ...enVivo,
          leidoEn: guardada?.leidaEn ?? lectura?.leidoEn ?? 0,
          fallo: lectura ? comoSeLeyo(lectura).fallo : 'sin-conexion',
        }}
        alPendiente={alPendiente}
      >
        {compartido || !lectura?.datos ? null : (
          <EnSuCelular
            quien={quien}
            cuenta={cuenta}
            sede={sede.nombre}
            datos={lectura.datos}
            leidaEn={lectura.leidoEn}
            alDia={lectura.error === null}
          />
        )}
      </ConLista>
    );
  }
  return <SinLista antetitulo={antetitulo} enVivo={enVivo} />;
}

/** Aún no se ha podido leer ninguna. */
function SinLista({
  antetitulo,
  enVivo: { lectura, cargando, refrescar },
}: {
  readonly antetitulo: string;
  readonly enVivo: ReturnType<typeof useMisTareas>;
}) {
  return (
    <>
      <EncabezadoPagina
        antetitulo={antetitulo}
        titulo="Tus habitaciones"
        descripcion="Las que te toca limpiar hoy."
      />
      {lectura ? (
        <FalloAlCargar
          que="tus habitaciones"
          sinConexion={lectura.error?.tipo === 'sin-conexion'}
          cargando={cargando}
          alReintentar={() => void refrescar()}
        />
      ) : (
        <CargandoFichas etiqueta="Cargando tus habitaciones" />
      )}
    </>
  );
}

/** Su lista guardada, mientras no se pueda leer la de ahora (#104). */
function useMientrasTanto(
  quien: Quien,
  lectura: Lectura<MisTareas> | undefined,
  compartido: boolean,
  seguia: boolean,
): ListaGuardada | null {
  const guardada = useListaGuardada();
  if (compartido || lectura?.datos || !guardada || !esDe(guardada, quien)) return null;
  const sirve = lectura ? lectura.error?.tipo !== 'sin-permiso' : seguia;
  return sirve ? guardada : null;
}

/** Deja la lista en su celular y, cuando ya marcó alguna y no falta enviar nada, ofrece poner ahí la app. */
function EnSuCelular({
  quien,
  cuenta,
  sede,
  datos,
  leidaEn,
  alDia,
}: {
  readonly quien: Quien;
  readonly cuenta: string;
  readonly sede: string;
  readonly datos: MisTareas;
  readonly leidaEn: number;
  readonly alDia: boolean;
}) {
  useGuardarLista(quien, { cuenta, sede }, datos, leidaEn);
  const { faltan, rechazadas } = useColaPropia(quien);
  const tranquila = alDia && faltan === 0 && rechazadas.length === 0;
  return <TarjetaInstalar visible={tranquila && datos.tareas.some((t) => t.estado === 'limpia')} />;
}

/** La lista de una persona, recién leída o guardada en su celular. */
export function ConLista({
  antetitulo,
  quien,
  datos,
  lectura,
  alPendiente,
  children,
}: {
  readonly antetitulo: string;
  readonly quien: Quien;
  readonly datos: MisTareas;
  readonly lectura: LecturaDeLista;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly children?: ReactNode;
}) {
  const marcado = useMarcar(quien, datos, lectura.refrescar);
  return (
    <>
      <EncabezadoPagina
        antetitulo={antetitulo}
        titulo={textoFaltan(marcado.lista)}
        descripcion={
          <EstadoEnvio
            cola={marcado}
            porLimpiar={marcado.lista.tareas.some((t) => t.estado === 'sucia')}
            lectura={lectura}
          />
        }
      />
      <ListaMisTareas
        datos={lectura.fallo === null ? datos : null}
        marcado={marcado}
        alPendiente={alPendiente}
      />
      {children}
    </>
  );
}
