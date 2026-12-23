import { exito, fallo, type Fecha, leerFecha, type Resultado, sumarDias } from '@gesthor/dominio';

import { textoDia } from '@/compartido/dominio/textos-tiempo';

import { contarNoches, cruzan, MAXIMO_NOCHES } from './noches';
import { leerPreciosEscritos } from './precios-escritos';
import type {
  CambiosTemporada,
  Campos,
  PreciosEscritos,
  Tarifas,
  Temporada,
  TemporadaNueva,
} from './tarifas';
import { textoRango } from './textos-fechas';

/** Lo que se llena de una temporada, tal como está en los campos. */
export interface TemporadaEscrita {
  readonly nombre: string;
  readonly desde: string;
  readonly hasta: string;
  /** Las noches elegidas, o vacío: sin mínimo. */
  readonly estanciaMinima: string;
  readonly precios: PreciosEscritos;
}

export interface TemporadaLeida {
  readonly datos: Omit<TemporadaNueva, 'temporadaId'>;
  /** Lo que cambió frente a la guardada. */
  readonly cambios: CambiosTemporada;
}

function errorDeCruce(rango: { desde: Fecha; hasta: Fecha }, otra: Temporada, hoy: Fecha): Campos {
  const donde = textoRango(otra.desde, otra.hasta, hoy);
  const choque = `Se cruza con ${otra.nombre} (${donde.charAt(0).toLowerCase()}${donde.slice(1)}).`;
  // Terminar antes solo sirve si todavía queda alguna noche por venir antes de la otra.
  if (rango.desde >= otra.desde || otra.desde <= hoy) {
    const salida = textoDia(sumarDias(otra.hasta, 1), hoy);
    return { desde: `${choque} Empieza desde el ${salida}.` };
  }
  return { hasta: `${choque} Termina máximo el ${textoDia(sumarDias(otra.desde, -1), hoy)}.` };
}

function validarNoches(
  escrita: TemporadaEscrita,
  previa: Temporada | null,
  { hoy, temporadas }: Tarifas,
): Resultado<{ desde: Fecha; hasta: Fecha }, Campos> {
  const [desde, hasta] = [leerFecha(escrita.desde), leerFecha(escrita.hasta)];
  if (!desde || !hasta) {
    return fallo({
      ...(desde ? {} : { desde: 'Elige la primera noche.' }),
      ...(hasta ? {} : { hasta: 'Elige la última noche.' }),
    });
  }
  if (hasta < desde) return fallo({ hasta: 'La última noche no puede ser antes de la primera.' });
  const noches = contarNoches(desde, hasta);
  if (noches > MAXIMO_NOCHES) {
    return fallo({
      hasta: `Son ${noches} noches: una temporada dura máximo un año. Revisa el año.`,
    });
  }
  const sinTocar = previa?.desde === desde && previa.hasta === hasta;
  if (!sinTocar && hasta < hoy) return fallo({ hasta: 'Esas fechas ya pasaron. Revisa el año.' });
  const otra = temporadas.find(
    (t) => t.temporadaId !== previa?.temporadaId && cruzan({ desde, hasta }, t),
  );
  return otra ? fallo(errorDeCruce({ desde, hasta }, otra, hoy)) : exito({ desde, hasta });
}

/** La API decide; aquí se marca todo lo que falta de una vez y se dice cómo salir de un cruce. */
export function validarTemporada(
  escrita: TemporadaEscrita,
  previa: Temporada | null,
  tarifas: Tarifas,
): Resultado<TemporadaLeida, Campos> {
  const nombre = escrita.nombre.trim().replace(/\s+/g, ' ');
  const noches = validarNoches(escrita, previa, tarifas);
  const precios = leerPreciosEscritos(previa?.precios ?? [], escrita.precios, {
    base: tarifas.base,
    alFaltar: ' o borra los otros valores para seguir el normal',
  });
  const estanciaMinima = escrita.estanciaMinima ? Number(escrita.estanciaMinima) : null;
  // Si se eliminó el único tipo que tenía precio, la temporada quedó sin ninguno y aún se puede corregir.
  const yaEstabaVacia = previa?.precios.length === 0 && previa.estanciaMinima === null;
  const vacia =
    precios.ok && precios.valor.quedan.length === 0 && !estanciaMinima && !yaEstabaVacia;
  const errores: Campos = {
    ...(nombre.length < 2 ? { nombre: 'Escribe el nombre, por ejemplo Fin de año.' } : {}),
    ...(noches.ok ? {} : noches.error),
    ...(precios.ok ? {} : precios.error),
    ...(vacia ? { precios: 'Pon al menos un precio o elige una estancia mínima.' } : {}),
  };
  if (!noches.ok || !precios.ok || Object.keys(errores).length > 0) return fallo(errores);
  const { desde, hasta } = noches.valor;
  const { quedan, cambios } = precios.valor;
  return exito({
    datos: { nombre, desde, hasta, estanciaMinima, precios: quedan },
    cambios: {
      ...(nombre === previa?.nombre ? {} : { nombre }),
      ...(desde === previa?.desde ? {} : { desde }),
      ...(hasta === previa?.hasta ? {} : { hasta }),
      ...(estanciaMinima === previa?.estanciaMinima ? {} : { estanciaMinima }),
      ...(cambios.length > 0 ? { precios: cambios } : {}),
    },
  });
}
