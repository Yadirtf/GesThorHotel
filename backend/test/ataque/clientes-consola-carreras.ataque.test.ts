import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { clientesDe, FUGA_CLIENTES, lista, type Operadora } from './apoyo-clientes';
import { limpiarClientes, ponerPrimeros, sembrarClientes } from './apoyo-clientes-siembra';
import { limpiarDerechos, sembrarCortesia } from './apoyo-cortesias';
import { consultar } from './apoyo-habitaciones';
import { quitarOperadores } from './apoyo-oferta';
import { restaurarHoteles } from './apoyo-sedes';
import { limpiar, operadora } from './apoyo-retirar';
import { usarIpsDesde } from './cliente';

/** La lista de clientes (#112) mientras cambia lo que muestra o quien la mira. */
const { hotelA, hotelB } = inject('entorno');
/** De un hotel propio: recorrer la lista gasta casi todo el cupo de una cuenta. */
let ana: Operadora;

usarIpsDesde(58_500);
beforeAll(async () => {
  await restaurarHoteles();
  await limpiarDerechos();
  await quitarOperadores();
  ana = await operadora();
});
afterAll(async () => {
  await restaurarHoteles();
  await limpiarDerechos();
  await limpiarClientes();
  await limpiar();
});

describe('a la vez', () => {
  it('mientras se registran hoteles, seguir la lista no repite ni salta los que ya estaban', async () => {
    const antes: string[] = [];
    for (let i = 0; i < 4; i += 1) antes.push(...(await sembrarClientes(15)));
    let sigue = true;
    const registros = (async () => {
      while (sigue) await sembrarClientes(3);
    })();
    const vistos: string[] = [];
    try {
      let siguiente: string | null = null;
      do {
        const r = await lista(ana.token, siguiente === null ? '' : `?cursor=${siguiente}`);
        expect(r.estado, r.texto).toBe(200);
        expect(clientesDe(r).length).toBeLessThanOrEqual(25);
        vistos.push(...clientesDe(r).map((c) => c.hotelId));
        siguiente = r.json?.siguiente as string | null;
      } while (siguiente !== null);
    } finally {
      sigue = false;
      await registros;
    }
    expect(new Set(vistos).size).toBe(vistos.length);
    expect(vistos).toEqual(expect.arrayContaining([...antes, hotelA.empresaId, hotelB.empresaId]));
    await limpiarClientes();
  });

  it('mientras se apagan y prenden sedes, siempre responde y el hotel no sale con las de otro', async () => {
    await ponerPrimeros([hotelA, hotelB]);
    await sembrarCortesia(hotelB, ana.cuentaId, 20);
    let sigue = true;
    const cambios = (async () => {
      for (let i = 0; sigue; i += 1)
        await consultar('UPDATE sedes SET estado = $2 WHERE empresa_id = $1', [
          hotelB.empresaId,
          i % 2 ? 'activa' : 'inactiva',
        ]);
    })();
    try {
      for (let vuelta = 0; vuelta < 3; vuelta += 1)
        for (const r of await Promise.all([1, 2, 3].map(() => lista(ana.token)))) {
          expect(r.estado, r.texto).toBe(200);
          const deB = clientesDe(r).find((c) => c.hotelId === hotelB.empresaId)!;
          expect(['0:', '2:Centro,Playa']).toContain(
            `${deB.sedes.cuantas}:${deB.sedes.nombres.join()}`,
          );
          const deA = clientesDe(r).find((c) => c.hotelId === hotelA.empresaId)!;
          expect(deA).toMatchObject({ sedes: { cuantas: 2 }, modulos: [] });
        }
    } finally {
      sigue = false;
      await cambios;
      await restaurarHoteles();
    }
  });

  it('destituida a mitad de camino: cada respuesta es la lista entera o un 403', async () => {
    // Otra cuenta propia: el administrador de B ya gasta su cupo por minuto en otros archivos.
    const beto = await operadora();
    const entera = (await lista(beto.token)).texto;
    const enVuelo = Array.from({ length: 12 }, () => lista(beto.token));
    await consultar('DELETE FROM plataforma.operadores WHERE cuenta_id = $1', [beto.cuentaId]);
    for (const r of await Promise.all(enVuelo)) {
      expect([200, 403], r.texto).toContain(r.estado);
      if (r.estado === 200) expect(r.texto).toBe(entera);
      else expect(r.json?.codigo).toBe('consola.solo_operador');
      expect(r.texto).not.toMatch(FUGA_CLIENTES);
    }
    expect((await lista(beto.token)).estado).toBe(403);
  });
});
