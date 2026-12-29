import { textoPersonas } from '@/compartido/dominio/textos-cantidad';
import { textoDinero } from '@/compartido/ui/dinero-escrito';
import { Icono } from '@/compartido/ui/iconos';
import type { GrupoDeRejilla, OpcionDeRejilla } from '@/compartido/ui/rejilla-opciones';

import { type HabitacionParaHoy, seEntregaYa, type TipoParaHoy } from '../../dominio/sin-reserva';

/** Las habitaciones por tipo, como se ofrecen en la rejilla. */
export const gruposDe = (
  tipos: readonly TipoParaHoy[],
  conPrecios: boolean,
  seVe: (habitacion: HabitacionParaHoy) => boolean,
): readonly GrupoDeRejilla[] =>
  tipos
    .map(({ tipo, habitaciones }) => ({
      clave: tipo.tipoId,
      titulo: tipo.nombre,
      detalle: `hasta ${textoPersonas(tipo.capacidad)}`,
      dato: conPrecios ? textoDinero(tipo.total) : '…',
      opciones: habitaciones
        .filter(seVe)
        .map((h) => opcionDe(h, `${tipo.nombre}, ${textoDinero(tipo.total)}`)),
    }))
    .filter(({ opciones }) => opciones.length > 0);

/** Una habitación en la rejilla; `cual` es lo que se ve alrededor y el lector de pantalla no sabe. */
export const opcionDe = (h: HabitacionParaHoy, cual: string): OpcionDeRejilla => ({
  valor: h.habitacionId,
  texto: h.numero,
  descripcion: `${cual}, ${comoEsta(h).toLowerCase()}`,
  insignia: seEntregaYa(h) ? null : <Falta habitacion={h} />,
});

function comoEsta(h: HabitacionParaHoy): string {
  if (seEntregaYa(h)) return 'Lista';
  if (h.porSalir) return 'Sin check\u2011out';
  return h.estado === 'fuera-de-servicio' ? 'Fuera de servicio' : 'Por limpiar';
}

const iconoDe = ({ porSalir, estado }: HabitacionParaHoy) =>
  porSalir ? 'reloj' : estado === 'fuera-de-servicio' ? 'prohibido' : 'escoba';

const Falta = ({ habitacion }: { readonly habitacion: HabitacionParaHoy }) => (
  <span className="flex items-start gap-1 text-detalle text-texto-suave">
    <Icono nombre={iconoDe(habitacion)} className="size-4 shrink-0" />
    {comoEsta(habitacion)}
  </span>
);
