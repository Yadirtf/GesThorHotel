import type { ReactNode } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CargandoFichas } from '@/compartido/ui/cargando-fichas';
import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoEnVivo } from '@/compartido/ui/estado-en-vivo';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { Importacion } from '../../dominio/importacion';
import { textoHabitaciones } from '../textos-inventario';
import { ERROR_ENVIO } from './textos-importar';
import { useImportacion } from './use-importacion';

interface Propiedades {
  /** El archivo sigue en la memoria: se puede revisar otra vez sin elegirlo. */
  readonly conArchivo: boolean;
  readonly alReintentar: () => void;
  readonly enlaceVer: ReactNode;
}

/** Una lista enviada, hasta que termina. */
export function ImportacionEnCurso({
  sedeId,
  importacionId,
  ...propiedades
}: Propiedades & { readonly sedeId: string; readonly importacionId: string }) {
  const { data } = useImportacion(sedeId, importacionId);
  const importacion = data?.importacion;
  if (importacion) {
    return (
      <ZonaEnfocada key={importacion.estado} className="space-y-6">
        <SegunEstado
          {...propiedades}
          importacion={importacion}
          sinConexion={data.error === 'sin-conexion'}
        />
      </ZonaEnfocada>
    );
  }
  if (data?.error) return <SinNoticia {...propiedades} error={data.error} />;
  return (
    <>
      <EncabezadoPagina titulo="Subir desde Excel" />
      <CargandoFichas etiqueta="Consultando cómo va" cantidad={1} />
    </>
  );
}

function SegunEstado({
  importacion,
  sinConexion,
  ...propiedades
}: Propiedades & { readonly importacion: Importacion; readonly sinConexion: boolean }) {
  switch (importacion.estado) {
    case 'pendiente':
      return <Pendiente {...propiedades} importacion={importacion} sinConexion={sinConexion} />;
    case 'lista':
      return <Lista importacion={importacion} enlaceVer={propiedades.enlaceVer} />;
    case 'fallida':
      return <Fallida {...propiedades} importacion={importacion} />;
  }
}

function Pendiente({
  importacion: { cuantas, demorada },
  sinConexion,
  ...propiedades
}: Propiedades & { readonly importacion: Importacion; readonly sinConexion: boolean }) {
  return (
    <>
      <EncabezadoPagina
        titulo={`Estamos creando ${textoHabitaciones(cuantas)}`}
        descripcion="Puede tardar un minuto. Si sales, sigue igual: verás el resultado en Habitaciones."
      />
      {demorada ? (
        <Aviso tono="advertencia" titulo="Está tardando más de lo normal">
          <p>Puedes intentarlo de nuevo: no se repite ninguna habitación.</p>
          <BotonReintentar {...propiedades} />
        </Aviso>
      ) : sinConexion ? (
        <EstadoEnVivo
          situacion="atrasado"
          texto="Sin conexión. La creación sigue; te mostraremos el resultado cuando vuelva."
        />
      ) : (
        <EstadoEnVivo situacion="cargando" texto="Creándolas…" />
      )}
    </>
  );
}

function Lista({
  importacion: { cuantas, creadas },
  enlaceVer,
}: {
  readonly importacion: Importacion;
  readonly enlaceVer: ReactNode;
}) {
  const hechas = creadas ?? 0;
  const yaEstaban = cuantas - hechas;
  return (
    <>
      <EncabezadoPagina
        antetitulo="Habitaciones"
        titulo={
          hechas === 0
            ? 'Ya tenías todas estas habitaciones'
            : `Listo. Creaste ${textoHabitaciones(hechas)}`
        }
        descripcion={
          yaEstaban === 0
            ? 'Ya están en su piso y con su tipo.'
            : yaEstaban === 1
              ? '1 ya existía y no se tocó.'
              : `${yaEstaban} ya existían y no se tocaron.`
        }
      />
      <div className="flex flex-col sm:flex-row">{enlaceVer}</div>
    </>
  );
}

function Fallida({
  importacion: { fallos },
  ...propiedades
}: Propiedades & { readonly importacion: Importacion }) {
  const mensajes = [
    ...new Set(fallos.map((f) => (f.valor ? `«${f.valor}»: ${f.mensaje}.` : `${f.mensaje}.`))),
  ];
  return (
    <>
      <EncabezadoPagina
        titulo="No se creó ninguna habitación"
        descripcion="Algo cambió en la sede después de enviar la lista."
      />
      <Aviso tono="peligro" titulo="Qué pasó">
        <ul className="space-y-1">
          {mensajes.slice(0, 5).map((mensaje) => (
            <li key={mensaje}>{mensaje}</li>
          ))}
          {mensajes.length > 5 ? <li>Y {mensajes.length - 5} más.</li> : null}
        </ul>
        <BotonReintentar {...propiedades} />
      </Aviso>
    </>
  );
}

function SinNoticia({
  error,
  ...propiedades
}: Propiedades & { readonly error: keyof typeof ERROR_ENVIO }) {
  const sinSaber = error === 'sin-conexion' || error === 'inesperado';
  return (
    <>
      <EncabezadoPagina titulo="Subir desde Excel" />
      {sinSaber ? (
        <Aviso tono="advertencia" titulo="Aún no sabemos cómo va">
          <p>No pudimos consultarlo. Lo intentamos de nuevo cada pocos segundos.</p>
        </Aviso>
      ) : (
        <Aviso tono="info" titulo={ERROR_ENVIO[error].titulo}>
          <p>{ERROR_ENVIO[error].detalle}</p>
          {error === 'sin-permiso' ? null : <BotonReintentar {...propiedades} />}
        </Aviso>
      )}
    </>
  );
}

function BotonReintentar({
  conArchivo,
  alReintentar,
}: Pick<Propiedades, 'conArchivo' | 'alReintentar'>) {
  return (
    <Boton variante="secundario" className="mt-3" onClick={alReintentar}>
      {conArchivo ? 'Revisar de nuevo' : 'Elegir archivo'}
    </Boton>
  );
}
