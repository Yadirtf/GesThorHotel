import { type Fecha, leerFecha, sumarDias } from '@gesthor/dominio';

import { textoNoches } from '@/compartido/dominio/textos-cantidad';
import { textoDiaSemana } from '@/compartido/dominio/textos-tiempo';
import { Campo } from '@/compartido/ui/campo';
import { GrupoCampos } from '@/compartido/ui/grupo-campos';
import { FilaCampos } from '@/compartido/ui/seccion-formulario';

import { contarNoches, ULTIMA_FECHA } from '../dominio/noches';
import type { Campos } from '../dominio/tarifas';

/** Repite lo elegido en palabras: quien confunde la última noche con el día de salida lo ve aquí. */
function resumen(desde: Fecha | null, hasta: Fecha | null, hoy: Fecha): string {
  if (!desde || !hasta || hasta < desde || hasta > ULTIMA_FECHA) return '';
  const noches = textoNoches(contarNoches(desde, hasta));
  const rango =
    desde === hasta
      ? `la del ${textoDiaSemana(desde, hoy)}`
      : `del ${textoDiaSemana(desde)} al ${textoDiaSemana(hasta, hoy)}`;
  return `${noches}: ${rango}. El ${textoDiaSemana(sumarDias(hasta, 1))} ya no se cobra este precio.`;
}

export function CamposNoches({
  desde,
  hasta,
  hoy,
  errores,
  alCambiar,
  alSalir,
}: {
  readonly desde: string;
  readonly hasta: string;
  readonly hoy: Fecha;
  readonly errores: Campos;
  readonly alCambiar: (cambio: { desde?: string; hasta?: string }) => void;
  readonly alSalir: () => void;
}) {
  // Hasta tener las dos no hay nada que revisar.
  const revisar = desde && hasta ? alSalir : undefined;
  return (
    <GrupoCampos titulo="¿Qué noches?">
      <FilaCampos>
        <Campo
          type="date"
          etiqueta="Primera noche"
          aria-required
          max={ULTIMA_FECHA}
          value={desde}
          error={errores.desde}
          onBlur={revisar}
          onChange={(e) => {
            alCambiar({ desde: e.target.value });
          }}
        />
        <Campo
          type="date"
          etiqueta="Última noche"
          aria-required
          min={desde || undefined}
          max={ULTIMA_FECHA}
          value={hasta}
          error={errores.hasta}
          onBlur={revisar}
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
