import { describe, expect, it } from 'vitest';
import {
  CLIENTES_POR_PAGINA,
  ListarClientes,
} from '../../../src/modulos/consola/aplicacion/listar-clientes';
import type { HotelListado } from '../../../src/modulos/consola/aplicacion/puertos/clientes';

const SESION = { cuentaId: 'cuenta', empresaId: 'empresa', sesionId: 'sesion' };
const hotel = (n: number): HotelListado => ({
  hotelId: `hotel-${n}`,
  razonSocial: `Hotel ${n} SAS`,
  registradoEn: new Date('2026-12-30T15:00:00Z'),
  sedes: [{ nombre: 'Centro' }],
});

/** Una consola con esos hoteles; `niega` dice cuál de las lecturas encuentra que ya no es operador. */
function armar(cuantos: number, niega?: 'hoteles' | 'planes' | 'modulos') {
  const pedidos: unknown[] = [];
  const responder = <T>(quien: typeof niega, valor: T, pedido: unknown) => {
    pedidos.push(pedido);
    return Promise.resolve(niega === quien ? ('sin-permiso' as const) : valor);
  };
  const hoteles = Array.from({ length: cuantos }, (_, i) => hotel(i + 1));
  const plan = { nombre: 'Esencial', estado: 'vigente' as const, ultimoDia: '2027-01-22' as never };
  const activos = [{ modulo: 'servicios' }, { modulo: 'servicios' }, { modulo: 'lavanderia' }];
  const listar = new ListarClientes(
    { leer: (_s, p) => responder('hoteles', hoteles.slice(0, p.cuantos), p) },
    { ejecutar: (_s, ids) => responder('planes', new Map([['hotel-1', plan]]), ids) },
    { ejecutar: (_s, ids) => responder('modulos', new Map([['hotel-1', activos]]), ids) },
  );
  return {
    pedidos,
    plan,
    leer: (despuesDe: string | null = null) => listar.ejecutar(SESION, despuesDe),
  };
}

describe('la lista de clientes (#112)', () => {
  it('junta el plan y los módulos de cada hotel, y cuenta en cuántas sedes está cada módulo', async () => {
    const { leer, plan } = armar(2);
    expect(await leer()).toEqual({
      ok: true,
      valor: {
        clientes: [
          {
            ...hotel(1),
            plan,
            modulos: [
              { modulo: 'servicios', sedes: 2 },
              { modulo: 'lavanderia', sedes: 1 },
            ],
          },
          { ...hotel(2), plan: null, modulos: [] },
        ],
        siguiente: null,
      },
    });
  });

  it('pide uno de más para saber si hay otra página, y no lee su plan', async () => {
    const { leer, pedidos } = armar(CLIENTES_POR_PAGINA + 1);
    const r = await leer('anterior');
    expect(r.ok && r.valor.clientes).toHaveLength(CLIENTES_POR_PAGINA);
    expect(r.ok && r.valor.siguiente).toBe(`hotel-${CLIENTES_POR_PAGINA}`);
    expect(pedidos[0]).toEqual({ despuesDe: 'anterior', cuantos: CLIENTES_POR_PAGINA + 1 });
    expect(pedidos[1]).toHaveLength(CLIENTES_POR_PAGINA);
  });

  it('con la página justa no ofrece otra vacía', async () => {
    const r = await armar(CLIENTES_POR_PAGINA).leer();
    expect(r.ok && r.valor.siguiente).toBeNull();
  });

  it.each(['hoteles', 'planes', 'modulos'] as const)(
    'si deja de ser operador al leer %s, no devuelve nada',
    async (cual) => {
      expect(await armar(1, cual).leer()).toMatchObject({
        ok: false,
        error: { codigo: 'consola.solo_operador' },
      });
    },
  );
});
