import { type ReactNode, useState } from 'react';

import { EncabezadoPagina } from '@/compartido/ui/encabezado-pagina';
import { EstadoVacio } from '@/compartido/ui/estado-vacio';

import { repetirTemporada } from '../dominio/noches';
import { sinTemporada } from '../dominio/tarifas';
import type { TemporadaEscrita } from '../dominio/validar-temporada';
import { ConTarifas, type TarifasListas } from './con-tarifas';
import { useCasosTarifas } from './contexto-tarifas';
import { FormularioTemporada } from './formulario-temporada';
import { escribirPrecios } from './escribir-precios';

export interface PropiedadesPaginaNuevaTemporada {
  readonly sedeId: string;
  /** La temporada pasada que se repite, con sus noches un año después. */
  readonly repetir?: string | undefined;
  readonly enlaceVolver: ReactNode;
  readonly alPendiente: (pendiente: boolean) => void;
  readonly alTerminar: (hecho: string) => void;
}

const TITULO = 'Crear una temporada';

export function PaginaNuevaTemporada(propiedades: PropiedadesPaginaNuevaTemporada) {
  return (
    <ConTarifas
      sedeId={propiedades.sedeId}
      titulo={TITULO}
      enlaceVolver={propiedades.enlaceVolver}
      alDia
    >
      {(listas) => <Contenido {...propiedades} {...listas} />}
    </ConTarifas>
  );
}

function Contenido({
  sedeId,
  repetir,
  enlaceVolver,
  alPendiente,
  alTerminar,
  tarifas,
  tipos,
}: PropiedadesPaginaNuevaTemporada & TarifasListas) {
  const casos = useCasosTarifas();
  // El id se genera una vez: tocar el botón dos veces no crea dos.
  const [temporadaId] = useState(() => crypto.randomUUID());
  const [modelo] = useState(() => tarifas.temporadas.find((t) => t.temporadaId === repetir));
  if (tipos.length === 0) {
    return (
      <EstadoVacio
        nivel={1}
        icono="cama"
        titulo="Primero crea tus habitaciones"
        descripcion="El precio se pone por tipo de habitación."
        accion={enlaceVolver}
      />
    );
  }
  const inicial = (): TemporadaEscrita => ({
    ...(modelo
      ? repetirTemporada(modelo, tarifas.hoy)
      : { nombre: '', desde: '', hasta: '', estanciaMinima: '' }),
    precios: escribirPrecios(tipos, modelo?.precios ?? [], tarifas.base),
  });
  return (
    <>
      {enlaceVolver}
      <EncabezadoPagina
        antetitulo="Tarifas"
        titulo={modelo ? `Repetir ${modelo.nombre}` : TITULO}
        descripcion={
          modelo
            ? 'Con los datos de la última vez. Revisa las fechas: Semana Santa y los puentes cambian cada año.'
            : 'Las noches con otro precio o con estancia mínima.'
        }
      />
      <FormularioTemporada
        sedeId={sedeId}
        tarifas={sinTemporada(tarifas, temporadaId)}
        previa={null}
        tipos={tipos}
        inicial={inicial}
        textoBoton="Crear temporada"
        guardar={(escrita) => casos.crearTemporada(temporadaId, escrita, tarifas)}
        alGuardar={(t) => {
          alTerminar(`Creaste la temporada ${t.nombre}`);
        }}
        alPendiente={alPendiente}
      />
    </>
  );
}
