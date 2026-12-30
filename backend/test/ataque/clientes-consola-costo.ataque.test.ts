import { performance } from 'node:perf_hooks';
import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import {
  arreglo,
  clientesDe,
  HOTELES,
  contextoDe,
  enBase,
  lista,
  llamadas,
  type Operadora,
  sid,
} from './apoyo-clientes';
import {
  limpiarClientes,
  limpiarPlanes,
  sembrarClientes,
  sembrarPlan,
} from './apoyo-clientes-siembra';
import { consultar } from './apoyo-habitaciones';
import { enviar, operador, quitarOperadores } from './apoyo-oferta';
import { usarIpsDesde } from './cliente';

/** Cuánto cuesta una página de la lista (#112) con la plataforma llena: 5.000 hoteles y medio millón de movimientos. */
const { hotelA } = inject('entorno');
const HOTELES_SEMBRADOS = 5_000;
/** Holgado para una máquina de pruebas ocupada: aquí tarda unas décimas. */
const LIMITE_MS = 1_500;
let ana: Operadora;
let nuevos: string[];

usarIpsDesde(58_800);
beforeAll(async () => {
  await quitarOperadores();
  await limpiarClientes();
  ana = await operador(hotelA.administrador);
  nuevos = await sembrarClientes(HOTELES_SEMBRADOS);
  // Dos sedes por hotel; los 25 primeros de la lista, diez. En cada una, tres módulos con nueve meses de renovaciones y cortes.
  const pesados = [...nuevos].sort().reverse().slice(0, 25);
  await consultar(
    `INSERT INTO sedes (empresa_id, nombre, ciudad)
     SELECT h, 'Sede ' || g, 'Cali' FROM unnest($1::uuid[]) h,
            generate_series(1, CASE WHEN h = ANY($2::uuid[]) THEN 10 ELSE 2 END) g`,
    [nuevos, pesados],
  );
  // Un mes por sentencia: juntos pasan del límite de 15 s por consulta en una máquina ocupada.
  for (let mes = 0; mes <= 8; mes += 1)
    await consultar(
      `INSERT INTO movimientos_derecho (empresa_id, sede_id, modulo, tipo, origen, desde, vence_en, pago_ref, actor_id)
       SELECT s.empresa_id, s.id, modulo, tipo, 'suscripcion', now() - ($3::int + 1) * interval '30 days',
              CASE WHEN tipo = 'otorgar' THEN now() - $3::int * interval '30 days' + interval '1 hour' END,
              'gta-' || $3::int, $2
         FROM sedes s, unnest(ARRAY['servicios', 'lavanderia', 'motor-reservas']) modulo,
              unnest(ARRAY['otorgar', 'revocar']) tipo
        WHERE s.empresa_id = ANY($1) AND NOT (tipo = 'revocar' AND $3::int = 0)`,
      [nuevos, ana.cuentaId, mes],
    );
  await sembrarPlan(nuevos);
  await consultar('ANALYZE', []);
}, 240_000);
afterAll(async () => {
  await limpiarPlanes();
  await limpiarClientes();
  await quitarOperadores();
  await consultar('ANALYZE', []);
}, 240_000);

async function medida<T>(trabajo: () => Promise<T>): Promise<[T, number]> {
  const inicio = performance.now();
  const valor = await trabajo();
  return [valor, Math.round(performance.now() - inicio)];
}

it('la primera página, con los hoteles más pesados, y una del fondo', async () => {
  const orden = [...nuevos].sort().reverse();
  await lista(ana.token);
  for (const [nombre, consulta] of [
    ['primera', ''],
    ['del medio', `?cursor=${orden[2_500]}`],
    ['del fondo', `?cursor=${orden[4_970]}`],
  ] as const) {
    const [r, ms] = await medida(() => lista(ana.token, consulta));
    process.stdout.write(`página ${nombre}: ${ms} ms, ${r.texto.length} bytes\n`);
    expect(r.estado, r.texto.slice(0, 200)).toBe(200);
    expect(clientesDe(r)).toHaveLength(25);
    expect(clientesDe(r)[0]?.plan).not.toBeNull();
    expect(clientesDe(r)[0]?.modulos).toHaveLength(3);
    expect(ms, nombre).toBeLessThan(LIMITE_MS);
    expect(r.texto.length).toBeLessThan(20_000);
  }
});

it('la ficha del hotel más pesado, también si lo último es de una sede que ya no está activa', async () => {
  const hotel = [...nuevos].sort().reverse()[0]!;
  for (const activas of [10, 1]) {
    await consultar(
      `UPDATE sedes SET estado = CASE WHEN n <= $2 THEN 'activa' ELSE 'inactiva' END
         FROM (SELECT id AS sede, row_number() OVER (ORDER BY id) AS n FROM sedes WHERE empresa_id = $1) x
        WHERE id = sede AND empresa_id = $1`,
      [hotel, activas],
    );
    const [r, ms] = await medida(() => enviar(ana.token, 'GET', `${HOTELES}/${hotel}`));
    process.stdout.write(`ficha con ${activas} sedes activas: ${ms} ms, ${r.texto.length} bytes\n`);
    expect(r.estado, r.texto.slice(0, 200)).toBe(200);
    expect(r.json?.sedes).toHaveLength(activas);
    expect(r.json?.historial).toHaveLength(20);
    expect(ms).toBeLessThan(LIMITE_MS);
  }
});

it('ocho a la vez no dejan esperando a los hoteles', async () => {
  const [rs, ms] = await medida(() =>
    Promise.all(Array.from({ length: 8 }, () => lista(ana.token))),
  );
  process.stdout.write(`ocho páginas a la vez: ${ms} ms\n`);
  for (const r of rs) expect(r.estado).toBe(200);
  expect(ms).toBeLessThan(LIMITE_MS * 3);
});

it('en la base, cada lectura al tope y repetida en la misma conexión sigue siendo barata', async () => {
  const pagina = arreglo([...nuevos].sort().reverse().slice(0, 50));
  await enBase(contextoDe(ana), async (b) => {
    for (const sql of llamadas(sid(ana), pagina, '51')) {
      const tiempos: number[] = [];
      // Más de cinco veces: después PostgreSQL puede pasarse a un plan genérico.
      for (let i = 0; i < 8; i += 1) tiempos.push((await medida(() => b.leer(sql)))[1]);
      process.stdout.write(`${/plataforma\.(\w+)/.exec(sql)?.[1]}: ${tiempos.join(', ')} ms\n`);
      expect(Math.max(...tiempos), sql.slice(0, 60)).toBeLessThan(LIMITE_MS);
    }
  });
});
