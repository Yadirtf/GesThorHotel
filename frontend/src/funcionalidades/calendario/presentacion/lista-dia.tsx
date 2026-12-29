import { FiltroFichas } from '@/compartido/ui/filtro-fichas';

import type { Calendario } from '../dominio/calendario';
import { cumple, delDia, type FiltroDia, FILTROS_DIA } from '../dominio/del-dia';
import { dondeEsta } from '../dominio/dejadas';
import { agrupar } from '../dominio/grupos';
import { conCambio, type VistaCalendario } from '../dominio/ventana';
import type { AccionesCalendario } from './cuadricula';
import { FichaDia } from './ficha-dia';

const TEXTOS: Readonly<Record<FiltroDia, string>> = {
  todas: 'Todas',
  llegan: 'Llegan',
  salen: 'Salen',
  libres: 'Libres',
};
const SIN_NINGUNA: Readonly<Record<FiltroDia, string>> = {
  todas: 'No hay habitaciones.',
  llegan: 'Nadie llega este día.',
  salen: 'Nadie sale este día.',
  libres: 'No queda ninguna libre para reservar este día.',
};

const SinNinguna = ({ filtro }: { readonly filtro: FiltroDia }) => (
  <p role="status" className="text-texto-suave">
    {SIN_NINGUNA[filtro]}
  </p>
);

/** Un solo día, para el celular: quién llega, quién sale y qué queda libre. */
export function ListaDia({
  calendario,
  vista,
  alCambiar,
  ...acciones
}: AccionesCalendario & {
  readonly calendario: Calendario;
  readonly vista: VistaCalendario;
  readonly alCambiar: (vista: VistaCalendario) => void;
}) {
  const filtro: FiltroDia = vista.solo ?? 'todas';
  const donde = dondeEsta(calendario);
  const grupos = agrupar(calendario, vista.por ?? 'piso').map((g) => ({
    ...g,
    fichas: g.habitaciones.map((h) => delDia(h, calendario, donde)),
  }));
  const todas = grupos.flatMap((g) => g.fichas);
  const conFichas = grupos
    .map((g) => ({ ...g, fichas: g.fichas.filter((f) => cumple(f, filtro)) }))
    .filter((g) => g.fichas.length > 0);
  const tipos = new Map(calendario.tipos.map((t) => [t.tipoId, t.nombre]));
  return (
    <div className="space-y-6">
      <FiltroFichas
        etiqueta="Ver las habitaciones"
        opciones={FILTROS_DIA.map((valor) => ({
          ...{ valor, texto: TEXTOS[valor] },
          cantidad: todas.filter((f) => cumple(f, valor)).length,
        }))}
        elegida={filtro}
        alElegir={(valor) => {
          const solo = FILTROS_DIA.find((f) => f === valor) ?? 'todas';
          alCambiar(conCambio(vista, { solo: solo === 'todas' ? null : solo }));
        }}
      />
      {conFichas.length === 0 ? <SinNinguna filtro={filtro} /> : null}
      {conFichas.map(({ id, nombre, fichas }) => (
        <section key={id} aria-labelledby={`grupo-${id}`} className="space-y-3">
          <h2 id={`grupo-${id}`} className="font-titulo text-subtitulo font-semibold">
            {nombre}
          </h2>
          <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {fichas.map((ficha) => (
              <FichaDia
                key={ficha.habitacion.habitacionId}
                ficha={ficha}
                tipo={tipos.get(ficha.habitacion.tipoId) ?? ''}
                dia={calendario.desde}
                hoy={calendario.hoy}
                {...acciones}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
