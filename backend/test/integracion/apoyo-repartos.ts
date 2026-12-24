import { randomUUID } from 'node:crypto';
import { Dinero, type Resultado } from '@gesthor/dominio';
import { expect } from 'vitest';
import { AnularMovimiento } from '../../src/modulos/folios/aplicacion/anular-movimiento';
import { CargarConsumo } from '../../src/modulos/folios/aplicacion/cargar-consumo';
import { ConsultarFolio } from '../../src/modulos/folios/aplicacion/consultar-folio';
import { RegistrarPago } from '../../src/modulos/folios/aplicacion/registrar-pago';
import { RepartirCuenta } from '../../src/modulos/folios/aplicacion/repartir-cuenta';
import type { VistaFolio } from '../../src/modulos/folios/aplicacion/vista-folio';
import type { ErrorFolio } from '../../src/modulos/folios/dominio/errores-folio';
import { RepositorioFoliosPg } from '../../src/modulos/folios/infraestructura/repositorio-folios-pg';
import { cuentaDeReservaPg } from '../../src/modulos/reservas/infraestructura/cuenta-de-reserva-pg';
import { conCajaAbierta } from './apoyo-caja-abierta';
import { codigo } from './apoyo-habitaciones';
import { crear, hotel, otroEjecutor, pedido, tipoCon } from './apoyo-reservas';

/** Una cuenta sobre la base real y dos instancias que la dividen (#96). */
const reloj = { ahora: () => new Date() };
export const instancia = () => {
  const repositorio = new RepositorioFoliosPg(otroEjecutor(), cuentaDeReservaPg);
  return {
    consultar: new ConsultarFolio(repositorio, reloj),
    cargar: new CargarConsumo(repositorio, reloj),
    pagar: new RegistrarPago(repositorio, reloj),
    anular: new AnularMovimiento(repositorio, reloj, randomUUID),
    repartir: new RepartirCuenta(repositorio, reloj),
  };
};
export const [f, otra] = [instancia(), instancia()];
export const pesos = (n: bigint) => Dinero.dePesos(n);
export const saldos = (r: Resultado<VistaFolio, ErrorFolio>) =>
  r.ok
    ? r.valor.subcuentas
        .slice(0, r.valor.cuentasEnUso)
        .map((c) => c.saldo.aTexto())
        .join(' y ')
    : r.error.codigo;
/** Dos noches de $ 120.000 y un agua de $ 5.001. */
export async function cuenta() {
  await conCajaAbierta(hotel.centro);
  const { tipoId } = await tipoCon(1, hotel.centro);
  const p = pedido(tipoId, 0, 2);
  expect(codigo(await crear.ejecutar(hotel.centro, p))).toBe('ok');
  const id = p.reservaId;
  const agua = randomUUID() as string;
  await f.cargar.ejecutar(
    hotel.centro,
    { movimientoId: agua, reservaId: id, concepto: 'Agua', monto: pesos(5_001n) },
    false,
  );
  const repartir = (versionVista: number, partes: Record<string, number[]>, desde = f) =>
    desde.repartir.ejecutar(hotel.centro, id, {
      versionVista,
      cargos: Object.entries(partes).map(([cargo, porcentajes]) => ({
        ...{ consumoId: cargo === 'hospedaje' ? null : cargo, porcentajes },
      })),
    });
  const pagar = (n: number, monto: bigint, saldoVisto: bigint, desde = f) =>
    desde.pagar.ejecutar(hotel.centro, {
      ...{ movimientoId: randomUUID(), reservaId: id, medio: 'efectivo', cuenta: n },
      ...{ monto: pesos(monto), saldoVisto: pesos(saldoVisto) },
    });
  return { id, agua, repartir, pagar };
}
