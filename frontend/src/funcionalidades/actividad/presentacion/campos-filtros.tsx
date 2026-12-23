import { useState } from 'react';

import { type Fecha, leerFecha } from '@gesthor/dominio';

import { textoDia } from '@/compartido/dominio/textos-tiempo';
import { Campo } from '@/compartido/ui/campo';
import { CampoSeleccion } from '@/compartido/ui/campo-seleccion';

import { type Grupo, GRUPOS } from '../dominio/actividad';
import { conPeriodo, errorDeFechas, type Filtros, limpiar, type Periodo } from '../dominio/filtros';

const TEXTO_PERIODO: Readonly<Record<Periodo, string>> = {
  hoy: 'Hoy',
  semana: 'Últimos 7 días',
  mes: 'Últimos 30 días',
  elegir: 'Elegir fechas',
};
const TEXTO_GRUPO: Readonly<Record<Grupo, string>> = {
  reservas: 'Reservas',
  cuentas: 'Cuentas y pagos',
  precios: 'Precios',
  habitaciones: 'Habitaciones',
  limpieza: 'Limpieza',
  huespedes: 'Huéspedes',
  companias: 'Empresas y agencias',
  equipo: 'Equipo y accesos',
  hotel: 'Hotel',
};
const PERIODOS = Object.entries(TEXTO_PERIODO).map(([valor, texto]) => ({ valor, texto }));
const TIPOS = GRUPOS.map((valor) => ({ valor, texto: TEXTO_GRUPO[valor] }));

export interface PersonaDelEquipo {
  readonly miembroId: string;
  readonly nombre: string;
  readonly estado: 'activo' | 'inactivo';
}

/** Fechas, persona y tipo. En el computador se aplican al elegir; en el celular, al tocar «Ver actividad». */
export function CamposFiltros({
  filtros,
  personas,
  hoy,
  alCambiar,
}: {
  readonly filtros: Filtros;
  readonly personas: readonly PersonaDelEquipo[];
  readonly hoy: Fecha;
  readonly alCambiar: (filtros: Filtros) => void;
}) {
  const { periodo = 'semana', persona = '', tipo = '' } = filtros;
  const cambiar = (cambio: Partial<Filtros>) => {
    alCambiar(limpiar({ ...filtros, ...cambio }));
  };
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <CampoSeleccion
        etiqueta="Fechas"
        opciones={PERIODOS}
        value={periodo}
        onChange={(e) => {
          alCambiar(conPeriodo(filtros, e.target.value as Periodo, hoy));
        }}
      />
      <CampoSeleccion
        etiqueta="Persona"
        indicacion="Todo el equipo"
        opciones={personas.map(({ miembroId, nombre, estado }) => ({
          valor: miembroId,
          texto: estado === 'activo' ? nombre : `${nombre} (sin acceso)`,
        }))}
        value={persona}
        onChange={(e) => {
          cambiar({ persona: e.target.value });
        }}
      />
      <CampoSeleccion
        etiqueta="Tipo"
        indicacion="Todo"
        opciones={TIPOS}
        value={tipo}
        onChange={(e) => {
          // «Todo» llega vacío y `limpiar` lo quita.
          cambiar({ tipo: e.target.value as Grupo });
        }}
      />
      {periodo === 'elegir' ? <DosFechas filtros={filtros} hoy={hoy} alCambiar={cambiar} /> : null}
    </div>
  );
}

/** Lo que dura un toque: un error que aparece antes mueve el botón y el toque se pierde. */
const ESPERA_MS = 250;

function DosFechas({
  filtros,
  hoy,
  alCambiar,
}: {
  readonly filtros: Filtros;
  readonly hoy: Fecha;
  readonly alCambiar: (cambio: Partial<Filtros>) => void;
}) {
  // Mientras se escribe con el teclado la fecha pasa por valores sin sentido: se avisa al terminar.
  const [escribiendo, setEscribiendo] = useState(false);
  const error = escribiendo ? undefined : errorDeFechas(filtros);
  const cambiar = (cambio: Partial<Filtros>) => {
    setEscribiendo(true);
    alCambiar(cambio);
  };
  return (
    <div
      className="grid gap-4 sm:col-span-3 sm:grid-cols-3"
      onBlur={() => {
        window.setTimeout(() => {
          setEscribiendo(false);
        }, ESPERA_MS);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') setEscribiendo(false);
      }}
    >
      <Campo
        type="date"
        etiqueta="Desde"
        max={hoy}
        value={filtros.desde ?? ''}
        onChange={(e) => {
          cambiar({ desde: e.target.value });
        }}
      />
      <Campo
        type="date"
        etiqueta="Hasta"
        max={hoy}
        value={filtros.hasta ?? ''}
        error={error}
        onChange={(e) => {
          cambiar({ hasta: e.target.value });
        }}
      />
    </div>
  );
}

/** «Últimos 7 días · Luis Pérez · Precios»: lo que se está viendo, para el celular. */
export function resumenFiltros(
  filtros: Filtros,
  personas: readonly PersonaDelEquipo[],
  hoy: Fecha,
): string {
  const dia = (texto = '') => textoDia(leerFecha(texto) ?? hoy, hoy);
  const { periodo = 'semana', desde, hasta, persona, tipo } = filtros;
  return [
    periodo === 'elegir' ? `${dia(desde)} a ${dia(hasta)}` : TEXTO_PERIODO[periodo],
    persona && (personas.find((p) => p.miembroId === persona)?.nombre ?? 'Una persona'),
    tipo && TEXTO_GRUPO[tipo],
  ]
    .filter(Boolean)
    .join(' · ');
}
