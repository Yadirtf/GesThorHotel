import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cuentaDe } from './apoyo-auditoria';
import {
  claves,
  clientesDe,
  FUGA_CLIENTES,
  FUNCIONES,
  lista,
  type Operadora,
  sinFugaClientes,
} from './apoyo-clientes';
import {
  limpiarClientes,
  limpiarPlanes,
  ponerPrimeros,
  sembrarClientes,
  sembrarPlan,
} from './apoyo-clientes-siembra';
import { limpiarDerechos, nitDe, sembrarCortesia } from './apoyo-cortesias';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { operador, quitarOperadores } from './apoyo-oferta';
import { restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Lo que la lista de clientes (#112) no puede contar, ni dejar por fuera, ni anotar en el registro. */
const { hotelA, hotelB } = inject('entorno');
let ops: Operadora[];
let marca: number;
let turno = 0;
const token = (): string => ops[(turno += 1) % ops.length]!.token;

usarIpsDesde(57_600);
beforeAll(async () => {
  marca = registroDesde().length;
  await restaurarHoteles();
  await limpiarDerechos();
  await quitarOperadores();
  ops = [await operador(hotelA), await operador(hotelB)];
  await sembrarCortesia(hotelB, ops[0]!.cuentaId, 20);
  await sembrarPlan([hotelB.empresaId]);
  await ponerPrimeros([hotelA, hotelB]);
});
afterAll(async () => {
  await limpiarDerechos();
  await limpiarPlanes();
  await limpiarClientes();
  await quitarOperadores();
});

/** Lo que nunca sale: identificación, correos, personas, sedes por dentro y motivos. */
async function secretos(): Promise<string[]> {
  const personas = [hotelA, hotelB].flatMap((h) => [h, h.administrador, h.recepcion]);
  return [
    await nitDe(hotelA),
    await nitDe(hotelB),
    ...personas.flatMap((p) => [p.correo, p.miembroId]),
    ...(await Promise.all(personas.map((p) => cuentaDe(p.miembroId)))),
    'Motivo secreto',
    // Lo que pagó: subtotal, IVA y total de sembrarOrden.
    ...['120000', '22800', '142800'],
  ];
}

describe('lo que cuenta la lista', () => {
  it('solo lo acordado: sin NIT, correos, personas, dinero, motivo ni ids de sede', async () => {
    const r = await lista(token());
    sinFugaClientes(r, 200, 'lista');
    expect(claves(r.json)).toEqual(
      [
        ...['clientes', 'cuantas', 'hotelId', 'modulo', 'modulos', 'nombres', 'plan'],
        ...['estado', 'nombre', 'razonSocial', 'registradoEn', 'sedes', 'siguiente', 'ultimoDia'],
      ].sort(),
    );
    expect(clientesDe(r).find((c) => c.hotelId === hotelB.empresaId)).toMatchObject({
      plan: { estado: 'vigente' },
      modulos: [{ modulo: 'servicios', sedes: 1 }],
    });
    for (const secreto of [...(await secretos()), hotelA.sedeId, hotelB.sedeId])
      expect(r.texto).not.toContain(secreto);
  });

  it('una razón social hostil sale como texto, sin romper el JSON', async () => {
    const [id] = await sembrarClientes(1);
    const hostil = 'Hotel Sembrado "},{"x":1 <script>\u202e\u2028 \'; --';
    await consultar('UPDATE empresas SET razon_social = $2 WHERE empresa_id = $1', [id, hostil]);
    const r = await lista(token());
    expect(clientesDe(r)[0]).toMatchObject({ hotelId: id, razonSocial: hostil, plan: null });
    expect(r.cabeceras['content-type']).toMatch(/^application\/json/);
    expect(r.cabeceras['x-content-type-options']).toBe('nosniff');
  });

  it('un NIT reservado sin su hotel no deja por fuera a los demás', async () => {
    await limpiarClientes();
    // Registrados en el mismo instante: manda el id, y el que falta cae en la primera página.
    const nuevos = (await sembrarClientes(30)).sort().reverse();
    // Como si soporte borrara la empresa: el NIT sigue reservado, sin clave foránea que lo impida.
    await consultar('DELETE FROM empresas WHERE empresa_id = $1', [nuevos[0]]);
    const vistos: string[] = [];
    let siguiente: string | null = null;
    do {
      const r = await lista(token(), siguiente === null ? '' : `?cursor=${siguiente}`);
      vistos.push(...clientesDe(r).map((c) => c.hotelId));
      siguiente = r.json?.siguiente as string | null;
    } while (siguiente !== null);
    await consultar('DELETE FROM plataforma.nits_registrados WHERE empresa_id = $1', [nuevos[0]]);
    expect(vistos).toEqual(
      expect.arrayContaining([...nuevos.slice(1), hotelA.empresaId, hotelB.empresaId]),
    );
  });
});

it('si la base falla en cualquiera de las tres lecturas: 500 limpio, y el registro no cuenta nada', async () => {
  const firmas = ['uuid, uuid, integer', 'uuid, uuid[]', 'uuid, uuid[]'];
  for (const [i, nombre] of FUNCIONES.entries()) {
    const funcion = `FUNCTION plataforma.${nombre}(${firmas[i]})`;
    await consultar(`REVOKE EXECUTE ON ${funcion} FROM gesthor_app`, []);
    try {
      sinFugaClientes(await lista(token()), 500, nombre);
    } finally {
      await consultar(`GRANT EXECUTE ON ${funcion} TO gesthor_app`, []);
    }
  }
  const registro = registroDesde(marca);
  for (const secreto of [...(await secretos()), 'Hotel Ataque B', 'Hotel Sembrado'])
    expect(registro).not.toContain(secreto);
  expect(registro).not.toMatch(FUGA_CLIENTES);
});
