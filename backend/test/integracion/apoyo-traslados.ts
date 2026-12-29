import { randomUUID } from 'node:crypto';
import { expect } from 'vitest';
import { CambiarCompania } from '../../src/modulos/companias/aplicacion/cambiar-compania';
import { CreditoDeCompaniaPg } from '../../src/modulos/companias/infraestructura/credito-de-compania-pg';
import {
  NombresCompaniasPg,
  RepositorioCompaniasPg,
} from '../../src/modulos/companias/infraestructura/repositorio-companias-pg';
import { ConsultarCartera } from '../../src/modulos/folios/aplicacion/consultar-cartera';
import { DeshacerTraslado } from '../../src/modulos/folios/aplicacion/deshacer-traslado';
import { TrasladarSaldo } from '../../src/modulos/folios/aplicacion/trasladar-saldo';
import { LectorCarteraPg } from '../../src/modulos/folios/infraestructura/lector-cartera-pg';
import { NombresHuespedesPg } from '../../src/modulos/huespedes/infraestructura/nombres-huespedes-pg';
import { NumerosDeReservaPg } from '../../src/modulos/reservas/infraestructura/numeros-de-reserva-pg';
import { crearCompania } from './apoyo-companias';
import { foliosPg } from './apoyo-folios';
import { codigo } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { alojable, llegar } from './apoyo-llegadas';
import { pesos, saldos } from './apoyo-repartos';
import { ejecutor, hotel, otroEjecutor } from './apoyo-reservas';

/** Pasar a una empresa lo que falta de una cuenta (#101), sobre la base real y desde dos procesos. */
const reloj = { ahora: () => new Date() };
export const idNuevo = (): string => randomUUID();
const proceso = () => {
  const folios = foliosPg(otroEjecutor());
  return {
    trasladar: new TrasladarSaldo(folios, new NombresHuespedesPg(ejecutor), reloj),
    deshacer: new DeshacerTraslado(folios, reloj, randomUUID),
  };
};
export const [uno, dos] = [proceso(), proceso()];
export const companias = new CambiarCompania(new RepositorioCompaniasPg(ejecutor), reloj);
export const cartera = new ConsultarCartera(
  new LectorCarteraPg(ejecutor),
  new CreditoDeCompaniaPg(ejecutor),
  new NombresCompaniasPg(ejecutor),
  new NumerosDeReservaPg(ejecutor),
  { leer: () => Promise.resolve({ personas: [] }) },
);

/** Una empresa a la que se le fía. */
export async function fiada(cupo: number | null = null) {
  const id = await crearCompania(hotel.empresaId, `Andinos ${randomUUID().slice(0, 6)}`);
  await filas('UPDATE companias SET plazo_dias = 30, cupo = $2 WHERE id = $1', [id, cupo]);
  return id;
}
/** Dos noches de $ 120.000 con el check-in hecho. */
export async function alojada(en = hotel.centro) {
  const { id } = await alojable(0, 2, en);
  const llegadaId = randomUUID() as string;
  expect(codigo(await llegar(id, { llegadaId }, en))).toBe('ok');
  return { id, llegadaId };
}
export const pasar = async (
  reservaId: string,
  companiaId: string,
  { desde = uno, en = hotel.centro, trasladoId = idNuevo(), saldo = 240_000n } = {},
) =>
  saldos(
    await desde.trasladar.ejecutar(
      en,
      { trasladoId, reservaId, cuenta: 1, companiaId, saldoVisto: pesos(saldo) },
      true,
    ),
  );
export const devolver = async (reservaId: string, trasladoId: string, desde = uno) =>
  saldos(
    await desde.deshacer.ejecutar(hotel.centro, reservaId, {
      ...{ trasladoId, motivo: 'cambio-la-cuenta' },
    }),
  );
