import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { SEMBRAR_ESTADIA } from '../integracion/rls/sembrar-estadia';
import { atacadas } from './apoyo-cambios';
import { dia, type TipoSembrado } from './apoyo-disponibilidad';
import { marcar } from './apoyo-estados';
import { cargar } from './apoyo-folios';
import { consultar, eventosDe } from './apoyo-habitaciones';
import { limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import {
  alojada,
  deshacer,
  entraHoy,
  limpiarLlegadas,
  limpiasEnVenta,
  llegar,
  niega,
  pedido,
  sinFuga,
} from './apoyo-llegadas';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Lo que el check-in debe dejar dicho (#98): quién respondió por la habitación y a quién se le cargó. */
const { hotelA } = inject('entorno');
let rosa: Llamar;
let t: TipoSembrado;

usarIpsDesde(30976);
const limpiarTodo = async () => {
  await consultar('DELETE FROM movimientos_folio WHERE empresa_id = ANY($1)', [atacadas()]);
  await limpiarLlegadas();
  await limpiarHuespedes();
};
beforeAll(async () => {
  await limpiarTodo();
  t = await limpiasEnVenta(await como('dueno'), 3);
  rosa = (await recepcionistas(1))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarTodo();
});

it('volver a dar por limpia una habitación ya usada, para poder entregarla, queda en la actividad', async () => {
  const habitacionId = t.ids[0]!;
  const id = await entraHoy(rosa, t.tipoId, habitacionId);
  // La limpiaron hace dos días y quien sale hoy durmió ahí después.
  await consultar(
    `WITH sin AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS rol)
     UPDATE estados_habitacion SET marcada_en = now() - interval '2 days'
      WHERE habitacion_id = $1 AND (SELECT rol FROM sin) = 'replica'`,
    [habitacionId],
  );
  await consultar(SEMBRAR_ESTADIA, [hotelA.empresaId, habitacionId, dia(-1), dia(0)]);
  niega(await llegar(rosa, id), 'llegada.habitacion_no_lista');
  const cambios = async () =>
    (await eventosDe(hotelA.empresaId, habitacionId)).filter(
      (e) => e === 'habitaciones.limpieza-confirmada',
    ).length;
  const antes = await cambios();
  sinFuga(await marcar(rosa, habitacionId, 'limpia', 'limpia'), 204, 'sigue limpia');
  expect(await cambios()).toBe(antes + 1);
  // Ya vale para hoy: repetirlo no llena la actividad.
  sinFuga(await marcar(rosa, habitacionId, 'limpia', 'limpia'), 204, 'otra vez');
  expect(await cambios()).toBe(antes + 1);
});

it('la que usó alguien que no se quedó no se le entrega a otro sin limpiarla', async () => {
  const id = await entraHoy(rosa, t.tipoId, t.ids[2]!);
  const llegadaId = await alojada(rosa, id);
  sinFuga(await deshacer(rosa, id, llegadaId, 'no-se-quedo'), 200, 'no se quedó');
  niega(await llegar(rosa, id, pedido({ versionVista: 3 })), 'llegada.habitacion_no_lista');
});

it('lo que consume quien se aloja no se anota a nombre de quien solo reservó', async () => {
  const leido = await ponerContacto('hotelA');
  const reservo = (await registrar(rosa, leido)).huespedId;
  const llego = (await registrar(rosa, leido)).huespedId;
  const id = await entraHoy(rosa, t.tipoId, t.ids[1]!, reservo);
  await alojada(rosa, id, { huespedId: llego });
  sinFuga(await cargar(rosa, id), 200, 'consumo');
  const [evento] = await consultar<{ huesped: string }>(
    `SELECT carga->>'huespedId' AS huesped FROM plataforma.outbox
      WHERE tipo = 'folios.consumo-cargado' AND carga->>'reservaId' = $1`,
    [id],
  );
  expect(evento?.huesped).toBe(llego);
});
