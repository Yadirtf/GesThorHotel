import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import type { Solicitante } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { ConsultarTarifas } from '../../src/modulos/tarifas/aplicacion/consultar-tarifas';
import { GestionarTemporadas } from '../../src/modulos/tarifas/aplicacion/gestionar-temporadas';
import { RepositorioTarifasPg } from '../../src/modulos/tarifas/infraestructura/repositorio-tarifas-pg';
import { codigo, s } from './apoyo-habitaciones';
import { cotizacion, crear, dia, ejecutor, hotel, pedido, tipoCon } from './apoyo-reservas';

/** Estancia mínima sobre la base real (#79): columna, permisos y la venta que la respeta. */
const repositorio = new RepositorioTarifasPg(ejecutor);
const reloj = { ahora: () => new Date() };
const temporadas = new GestionarTemporadas(repositorio, reloj);
const consultar = new ConsultarTarifas(repositorio, reloj);
const pedida = (desde: number, hasta: number) => ({
  temporadaId: randomUUID() as string,
  nombre: 'Puente',
  desde: dia(desde) as string,
  hasta: dia(hasta) as string,
  estanciaMinima: 3 as number | null,
  precios: [],
});
const minimaDe = async (id: string, quien: Solicitante) =>
  (await consultar.ejecutar(quien)).temporadas.find((t) => t.temporadaId === id)?.estanciaMinima;

describe('estancia mínima en PostgreSQL', () => {
  it('una temporada sin precios exige sus noches al cotizar y al vender, solo en su sede', async () => {
    const [{ tipoId }, enPlaya] = [await tipoCon(1), await tipoCon(1, hotel.playa)];
    const t = pedida(40, 45);
    expect(codigo(await temporadas.crear(hotel.centro, t))).toBe('ok');
    expect(codigo(await temporadas.crear(hotel.centro, t))).toBe('ok');
    expect(await cotizacion(40, 42)).toMatchObject({
      estanciaMinima: 3,
      otrasFechas: [
        { entrada: dia(39), salida: dia(41) },
        { entrada: dia(46), salida: dia(48) },
      ],
    });
    expect((await cotizacion(40, 42, hotel.playa)).estanciaMinima).toBeNull();
    const ejecutar = (p: ReturnType<typeof pedido>, quien = hotel.centro) =>
      crear.ejecutar(quien, p).then(codigo);
    expect(await ejecutar(pedido(tipoId, 40, 42))).toBe('reserva.estancia_minima');
    expect(await ejecutar(pedido(enPlaya.tipoId, 40, 42), hotel.playa)).toBe('ok');
    expect(await ejecutar(pedido(tipoId, 40, 43))).toBe('ok');
  });

  it('se cambia y se quita', async () => {
    const { tipoId } = await tipoCon(1);
    const t = { ...pedida(60, 61), precios: [{ tipoId, precio: '200000' }] };
    expect(codigo(await temporadas.crear(hotel.centro, t))).toBe('ok');
    for (const estanciaMinima of [30, null, 2]) {
      const r = await temporadas.editar(hotel.centro, t.temporadaId, { estanciaMinima });
      expect(codigo(r)).toBe('ok');
      expect(await minimaDe(t.temporadaId, hotel.centro)).toBe(estanciaMinima);
    }
  });

  it('la base respalda los límites', async () => {
    for (const mala of [0, 1, 31, -3]) {
      await expect(
        s.admin.pool.query('UPDATE temporadas SET estancia_minima = $2 WHERE empresa_id = $1', [
          hotel.empresaId,
          mala,
        ]),
      ).rejects.toMatchObject({ constraint: 'temporadas_estancia_minima' });
    }
  });
});
