import { textoDia } from './textos-tiempo';

const partes = (fecha: string) => ({ ano: fecha.slice(0, 4), mes: fecha.slice(0, 7) });
const soloDia = (fecha: string) => String(Number(fecha.slice(8)));

/** «Del 1 al 31 de diciembre», «Del 28 de noviembre al 4 de diciembre» o «20 de diciembre». Con el año si no es el de `hoy`. */
export function textoRango(desde: string, hasta: string, hoy: string): string {
  if (desde === hasta) return textoDia(desde, hoy);
  const [a, b] = [partes(desde), partes(hasta)];
  if (a.mes === b.mes) return `Del ${soloDia(desde)} al ${textoDia(hasta, hoy)}`;
  // De un año a otro se dicen los dos: con uno solo no se sabe de cuál es la primera.
  const visto = (fecha: string, otra: string) =>
    a.ano === b.ano ? textoDia(fecha, hoy) : textoDia(fecha, otra);
  return `Del ${visto(desde, hasta)} al ${visto(hasta, desde)}`;
}
