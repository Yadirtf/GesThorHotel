import { useMutation } from '@tanstack/react-query';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CampoArchivo } from '@/compartido/ui/campo-archivo';
import { descargarArchivo } from '@/compartido/ui/descargar-archivo';
import { Icono } from '@/compartido/ui/iconos';
import { SeccionFormulario } from '@/compartido/ui/seccion-formulario';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import { MAXIMO_HABITACIONES } from '../../dominio/inventario';
import { useCasosInventario } from '../contexto-inventario';
import { enLista } from '../textos-inventario';
import { ERROR_LECTURA } from './textos-importar';
import type { ImportarVivo } from './use-importar';

/** Qué ofrece el selector del dispositivo. Los nombres van también por tipo: Android no siempre mira la extensión. */
export const ACEPTA_EXCEL =
  '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Bajar la plantilla y subirla llena. */
export function PasoArchivo({
  tipos,
  importar,
  alCrearTipo,
}: {
  readonly tipos: readonly string[];
  readonly importar: ImportarVivo;
  readonly alCrearTipo: () => void;
}) {
  const { lectura, vuelta, elegir } = importar;
  const leyendo = lectura.estado === 'leyendo';
  return (
    <>
      <ErrorDeLectura key={vuelta} importar={importar} />
      <Tarjeta aria-label="Pasos para subir las habitaciones" className="space-y-8">
        <SeccionFormulario
          numero={1}
          titulo="Llena la plantilla"
          descripcion="Una fila por habitación: número, piso y tipo. Tus tipos ya vienen en la lista."
        >
          <Plantilla tipos={tipos} alCrearTipo={alCrearTipo} />
        </SeccionFormulario>
        <SeccionFormulario
          numero={2}
          titulo="Súbela"
          descripcion="También sirve una lista tuya, si la primera fila dice Número y Tipo."
        >
          <CampoArchivo
            etiqueta="Elegir archivo"
            ayuda={`Archivo .xlsx, hasta ${MAXIMO_HABITACIONES} habitaciones. Se lee en tu dispositivo.`}
            acepta={ACEPTA_EXCEL}
            ocupado={leyendo}
            textoOcupado="Leyendo tu archivo…"
            alElegir={elegir}
          />
        </SeccionFormulario>
      </Tarjeta>
    </>
  );
}

export function ErrorDeLectura({ importar: { lectura } }: { readonly importar: ImportarVivo }) {
  if (lectura.estado !== 'error') return null;
  const { titulo, detalle } = ERROR_LECTURA[lectura.error];
  return (
    <ZonaEnfocada>
      <Aviso tono="peligro" titulo={titulo}>
        <p>{detalle}</p>
      </Aviso>
    </ZonaEnfocada>
  );
}

function Plantilla({
  tipos,
  alCrearTipo,
}: {
  readonly tipos: readonly string[];
  readonly alCrearTipo: () => void;
}) {
  const { importacion } = useCasosInventario();
  const descarga = useMutation({
    mutationFn: () => importacion.crearPlantilla(tipos),
    onSuccess: (r) => {
      if (r.ok) descargarArchivo(r.valor, 'habitaciones-gesthor.xlsx');
    },
  });
  const error = descarga.data && !descarga.data.ok ? ERROR_LECTURA[descarga.data.error] : null;
  return (
    <>
      <Boton
        variante="secundario"
        className="w-full py-2 whitespace-normal sm:w-auto"
        cargando={descarga.isPending}
        onClick={() => {
          descarga.mutate();
        }}
      >
        {descarga.isPending ? null : <Icono nombre="descargar" />}
        Descargar plantilla
      </Boton>
      {error ? (
        <Aviso tono="peligro" titulo={error.titulo}>
          <p>{error.detalle}</p>
        </Aviso>
      ) : null}
      <p role="status" className="text-detalle text-texto-suave">
        {descarga.data?.ok ? 'Descargada. ' : ''}
        Ábrela con Excel u Hojas de cálculo de Google. Al terminar, guárdala como Excel (.xlsx).
      </p>
      <div>
        <p className="text-texto-suave">Tus tipos: {resumirTipos(tipos)}.</p>
        <Boton variante="fantasma" className="-ml-2 px-2 underline" onClick={alCrearTipo}>
          Crear otro tipo
        </Boton>
      </div>
    </>
  );
}

const resumirTipos = (tipos: readonly string[]): string =>
  tipos.length > 6 ? enLista([...tipos.slice(0, 5), `${tipos.length - 5} más`]) : enLista(tipos);
