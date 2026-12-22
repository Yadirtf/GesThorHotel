import { type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';

import { Campo } from '@/compartido/ui/campo';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { FilaCampos } from '@/compartido/ui/seccion-formulario';

import { contarNoches } from '../dominio/noches';
import type { Campos } from '../dominio/tarifas';
import { textoDiaSemana, textoNoches } from '../dominio/textos-fechas';

/** Repite lo elegido en palabras: quien confunde la última noche con el día de salida lo ve aquí. */
function resumen(desde: Fecha | null, hasta: Fecha | null, hoy: Fecha): string {
  if (!desde || !hasta || hasta < desde) return '';
  const vuelve = textoDiaSemana(sumarDias(hasta, 1), hoy);
  return `${textoNoches(contarNoches(desde, hasta))}: del ${textoDiaSemana(desde, hoy)} al ${textoDiaSemana(hasta, hoy)}. Desde el ${vuelve} vuelve el precio normal.`;
}

export function CamposNoches({
  desde,
  hasta,
  hoy,
  errores,
  alCambiar,
}: {
  readonly desde: string;
  readonly hasta: string;
  readonly hoy: Fecha;
  readonly errores: Campos;
  readonly alCambiar: (cambio: { desde?: string; hasta?: string }) => void;
}) {
  return (
    <GrupoCampos titulo="¿Qué noches?">
      <FilaCampos>
        <Campo
          type="date"
          etiqueta="Primera noche"
          aria-required
          value={desde}
          error={errores.desde}
          onChange={(e) => {
            alCambiar({ desde: e.target.value });
          }}
        />
        <Campo
          type="date"
          etiqueta="Última noche"
          aria-required
          min={desde || undefined}
          value={hasta}
          error={errores.hasta}
          onChange={(e) => {
            alCambiar({ hasta: e.target.value });
          }}
        />
      </FilaCampos>
      <p aria-live="polite" className="min-h-5 text-detalle text-texto-suave">
        {resumen(leerFecha(desde), leerFecha(hasta), hoy)}
      </p>
    </GrupoCampos>
  );
}
