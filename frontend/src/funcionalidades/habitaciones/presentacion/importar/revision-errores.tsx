import { Fragment, useState } from 'react';

import { Aviso } from '@/compartido/ui/aviso';
import { Boton } from '@/compartido/ui/boton';
import { CampoArchivo } from '@/compartido/ui/campo-archivo';
import { Ficha, ListaFichas } from '@/compartido/ui/lista-fichas';
import { Tarjeta } from '@/compartido/ui/tarjeta';
import { ZonaEnfocada } from '@/compartido/ui/zona-enfocada';

import type { ErrorFila, Revision } from '../../dominio/revisar-filas';
import { ACEPTA_EXCEL } from './paso-archivo';
import { resumirTipos, textoFilas } from './textos-importar';
import type { ImportarVivo } from './use-importar';

const A_LA_VISTA = 20;

function titulo({ filasMalas, tope, errores, tiposFaltantes }: Revision): string {
  if (filasMalas === 0 && tope !== null) return 'Son más de las que caben en una sede';
  if (errores.length === 0) {
    return tiposFaltantes.length === 1
      ? 'Falta crear un tipo de habitación'
      : `Falta crear ${tiposFaltantes.length} tipos de habitación`;
  }
  return filasMalas === 1 ? 'Hay 1 fila por corregir' : `Hay ${filasMalas} filas por corregir`;
}

const CORREGIR =
  'Corrígelas en Excel, guarda y vuelve a subir el archivo. Aún no se ha creado ninguna habitación.';

const comoArreglarTipos = (cuantos: number): string =>
  cuantos === 1
    ? 'Si es un tipo nuevo, créalo aquí y no tienes que volver a subir el archivo. Si está mal escrito, corrígelo en Excel. Aún no se ha creado ninguna habitación.'
    : 'Si son tipos nuevos, créalos aquí y no tienes que volver a subir el archivo. Si están mal escritos, corrígelos en Excel. Aún no se ha creado ninguna habitación.';

/** Todo lo que impide crear la lista, dicho de una vez para corregir el archivo una sola vez. */
export function RevisionErrores({
  revision,
  tipos,
  importar,
  alCrearTipo,
}: {
  readonly revision: Revision;
  readonly tipos: readonly string[];
  readonly importar: ImportarVivo;
  readonly alCrearTipo: (nombre: string) => void;
}) {
  const { errores, tiposFaltantes, tope } = revision;
  const Zona = importar.lectura.estado === 'error' ? Fragment : ZonaEnfocada;
  const soloTipos = errores.length === 0 && tope === null;
  return (
    <>
      <Zona>
        <Aviso tono="advertencia" titulo={titulo(revision)}>
          {tope ? <p>{tope}</p> : null}
          <p>{soloTipos ? comoArreglarTipos(tiposFaltantes.length) : CORREGIR}</p>
          {!soloTipos && tiposFaltantes.length > 0 ? (
            <p>Los tipos nuevos los puedes crear aquí.</p>
          ) : null}
          {tiposFaltantes.length > 0 ? <p>Tus tipos: {resumirTipos(tipos)}.</p> : null}
        </Aviso>
      </Zona>
      {tiposFaltantes.length > 0 ? (
        <ListaFichas etiqueta="Tipos que faltan">
          {tiposFaltantes.map(({ nombre, filas }) => (
            <Ficha
              key={nombre}
              titulo={`El tipo «${nombre}» no existe`}
              detalles={[`Está en ${filas.length === 1 ? 'la' : 'las'} ${textoFilas(filas)}.`]}
              accion={
                <Boton
                  variante={soloTipos ? 'primario' : 'secundario'}
                  className="max-w-full py-2 whitespace-normal"
                  onClick={() => {
                    alCrearTipo(nombre);
                  }}
                >
                  Crear el tipo {nombre}
                </Boton>
              }
            />
          ))}
        </ListaFichas>
      ) : null}
      {errores.length > 0 ? <ListaErrores errores={errores} /> : null}
      <CampoArchivo
        etiqueta="Elegir el archivo corregido"
        acepta={ACEPTA_EXCEL}
        variante={soloTipos ? 'secundario' : 'primario'}
        alElegir={importar.elegir}
      />
    </>
  );
}

function ListaErrores({ errores }: { readonly errores: readonly ErrorFila[] }) {
  const [todos, setTodos] = useState(false);
  const visibles = todos ? errores : errores.slice(0, A_LA_VISTA);
  return (
    <Tarjeta aria-label="Filas por corregir" className="space-y-4">
      <ul className="divide-y divide-borde">
        {visibles.map(({ fila, texto }, i) => (
          <li key={i} className="py-2 break-words">
            <strong className="font-semibold">Fila {fila}:</strong> {texto}
          </li>
        ))}
      </ul>
      {visibles.length < errores.length ? (
        <Boton
          variante="secundario"
          onClick={() => {
            setTodos(true);
          }}
        >
          Ver los demás ({errores.length - visibles.length})
        </Boton>
      ) : null}
    </Tarjeta>
  );
}
