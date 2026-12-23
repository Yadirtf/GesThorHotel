import { expect } from 'vitest';
import { dia } from './apoyo-disponibilidad';
import type { Llamar } from './apoyo-invitaciones';
import { choque, type Empleado, enVenta, pedido, recepcionistas, reservar } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { precios, sinFuga, temporada, TEMPORADAS } from './apoyo-tarifas';
import type { Respuesta } from './cliente';

/** Apoyo de los ataques a la estancia mínima (#79): un tipo a $ 120.000 la noche y una temporada con mínimo. */
const NOMBRE = 'Puente Secreto';
/** La restricción, los errores de la base y el nombre de la temporada: nada de eso sale al vender. */
export const FUGA_ESTANCIA =
  /temporadas_estancia|check constraint|smallint|"23514"|"22003"|Puente Secreto/;

let admin: Llamar;
let personal: Empleado[] = [];
let tipoId: string;
let turno = 0;

export const contratar = async (): Promise<void> => {
  await restaurarHoteles();
  personal = await recepcionistas(6);
};
/** Los hoteles vacíos y, en el centro, un tipo nuevo con 20 habitaciones. */
export async function preparar() {
  await restaurarHoteles();
  admin = await como('administrador');
  ({ tipoId } = await enVenta(admin, 20));
  return { admin, tipoId };
}

/** Una temporada sin precios propios, solo con el mínimo. Devuelve su ruta. */
export async function conMinimo(noches: number | null, [desde, hasta] = [10, 14], quien = admin) {
  const otras = noches === null ? { precios: precios(tipoId, '120000') } : { precios: [] };
  const t = temporada(tipoId, { nombre: NOMBRE, desde: dia(desde), hasta: dia(hasta), ...otras });
  const r = await quien('POST', TEMPORADAS, { ...t, estanciaMinima: noches });
  sinFuga(r, 201, 'crear con mínimo');
  expect(r.json?.estanciaMinima).toBe(noches);
  return `${TEMPORADAS}/${t.temporadaId}`;
}
/** Pide `noches` desde el día `desde` con el total correcto: solo puede fallar por el mínimo. */
export const estadia = (desde: number, noches: number, cambios = {}) =>
  pedido(tipoId, {
    entrada: dia(desde),
    salida: dia(desde + noches),
    totalVisto: `${120_000 * noches}.00`,
    ...cambios,
  });
export const recepcion = (): Llamar => personal[(turno += 1) % personal.length]!.llamar;
export const vender = (cuerpo: unknown) => reservar(recepcion(), cuerpo);
export const negada = (r: Respuesta, muestra: string) => {
  choque(r, 'reserva.estancia_minima', muestra);
  expect(r.texto).not.toMatch(FUGA_ESTANCIA);
};
