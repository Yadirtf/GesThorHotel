import { randomUUID } from 'node:crypto';
import { expect, it } from 'vitest';
import { conCajaAbierta } from './apoyo-caja-abierta';
import { cancelada, cerrar, noche, vendidaAntes, ver } from './apoyo-cierre';
import { s } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { hotel, tipoCon } from './apoyo-reservas';

/** Lo que hace pensar que quien «no llegó» sí llegó (#109, ADR-0042). */
const AYER = noche(-1);

it('avisa si la cuenta tiene consumos o pagos desde la entrada; lo anulado no cuenta, y un check-in deshecho sí', async () => {
  const { ids } = await tipoCon(5);
  const llegaron = [];
  for (const id of ids) llegaron.push(await vendidaAntes(id, AYER, noche(1)));
  const [consumio, pago, pagoAntes, anulado, deshecha] = llegaron as [
    string,
    string,
    string,
    string,
    string,
  ];
  const anotar = async (reservaId: string, tipo: 'consumo' | 'pago', en: string) => {
    const id = randomUUID();
    await s.admin.pool.query(
      `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, medio, registrado_en)
       VALUES ($1, $2, $3, $4, $5::text, 5000, CASE WHEN $5::text = 'consumo' THEN 'Agua' END,
               CASE WHEN $5::text = 'pago' THEN 'nequi' END, $6::date + time '20:00')`,
      [hotel.empresaId, hotel.centro.acceso.sedeActivaId, id, reservaId, tipo, en],
    );
    return id;
  };
  await conCajaAbierta(hotel.centro);
  await anotar(consumio, 'consumo', AYER);
  await anotar(pago, 'pago', AYER);
  await anotar(pagoAntes, 'pago', noche(-5));
  const original = await anotar(anulado, 'consumo', AYER);
  await s.admin.pool.query(
    `INSERT INTO movimientos_folio (empresa_id, sede_id, id, reserva_id, tipo, monto, concepto, anula_id, motivo)
     VALUES ($1, $2, gen_random_uuid(), $3, 'consumo', -5000, 'Agua', $4, 'repetido')`,
    [hotel.empresaId, hotel.centro.acceso.sedeActivaId, anulado, original],
  );
  await s.admin.pool.query(
    `INSERT INTO llegadas (empresa_id, sede_id, id, reserva_id, primera_noche)
     VALUES ($1, $2, gen_random_uuid(), $3, $4)`,
    [hotel.empresaId, hotel.centro.acceso.sedeActivaId, deshecha, AYER],
  );
  const { llegadas } = await ver();
  const senales = llegaron.map(
    (id) => llegadas.primeras.find((l) => l.reservaId === id)?.conSenales,
  );
  expect(senales).toEqual([true, true, false, false, true]);

  // Quien no vio la señal no suelta la habitación; quien la vio y confirma, sí, y queda en el registro.
  const m = { reservaId: consumio, penalidadVista: '0.00' };
  expect(await cerrar(AYER, AYER, [m])).toBe('cierre.cambio');
  expect(await cancelada(consumio)).toBeUndefined();
  expect(await cerrar(AYER, AYER, [{ ...m, senalesVistas: true }])).toBe('ok');
  const [hecho] = await filas<{ carga: object }>(
    "SELECT carga FROM plataforma.outbox WHERE tipo = 'reservas.no-show-marcado' AND carga->>'reservaId' = $1",
    [consumio],
  );
  expect(hecho?.carga).toMatchObject({ conSenales: true });
});
