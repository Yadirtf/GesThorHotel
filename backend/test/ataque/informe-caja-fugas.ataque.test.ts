import { afterAll, beforeAll, expect, inject, it } from 'vitest';
import { administradoras, anular } from './apoyo-anular';
import { cerrada, cerrar, conCaja, conteo } from './apoyo-caja';
import { conCompania } from './apoyo-companias';
import { cargar, consumo, desdeHoy, pagarSinAbrir as pagar, pago, sinFuga } from './apoyo-folios';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { type Ficha, limpiarHuespedes, ponerContacto, registrar } from './apoyo-huespedes';
import { cuadra, de, detalle, lista, resumen, type Resumen } from './apoyo-informe-caja';
import { contador } from './apoyo-informes';
import { anularle, pagado, pago as pagoDeEmpresa, retuvo } from './apoyo-pagar-compania';
import { fiarle } from './apoyo-pagos-compania';
import { despedir, type Empleado, enVenta, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Lo que se escapa del informe de caja (#110): ni huésped, ni conceptos, ni ids, en las respuestas o en el registro. */
const marca = registroDesde().length;
const { hotelA } = inject('entorno');
let ana: Empleado;
let beto: Empleado;
let anula: Empleado;
let mira: Empleado;
let tipoId: string;
let f: Ficha;

usarIpsDesde(56384);
beforeAll(async () => {
  await limpiarTraslados();
  await limpiarHuespedes();
  ({ tipoId } = await enVenta(await como('dueno'), 2));
  [ana] = (await recepcionistas(1)) as [Empleado];
  [beto, anula] = (await administradoras(2)) as [Empleado, Empleado];
  mira = await contador();
  f = await registrar(ana.llamar, await ponerContacto('hotelA'), { nombres: 'Zunilda Sintética' });
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
  await limpiarHuespedes();
});
const suyo = (total: Resumen, { miembroId }: Empleado) =>
  total.personas.find((p) => p.persona?.miembroId === miembroId)!;

it('lo de una empresa va en su caja, lo retenido aparte, y nada dice de quién ni con qué ids', async () => {
  const secreto = { razonSocial: 'Turismo Pagador', correo: 'secreto@agencia.test' };
  const c = await conCompania(await como('dueno'), {
    ...secreto,
    credito: { plazoDias: 47, cupo: '7654321' },
  });
  const caja = await conCaja(beto.llamar);
  const reserva = await desdeHoy(beto.llamar, tipoId, { huespedId: f.huespedId });
  const agua = consumo({ concepto: 'Concepto Reservadísimo' });
  sinFuga(await cargar(beto.llamar, reserva, agua), 200, 'consumo');
  const mal = pago({ monto: '45000.00', saldoVisto: '245000.00' });
  sinFuga(await pagar(beto.llamar, reserva, mal), 200, 'pagar');
  await fiarle(c.companiaId, reserva, '100000');
  const de1000 = await pagado(beto.llamar, c.companiaId, pagoDeEmpresa({ medio: 'transferencia' }));
  const ica = retuvo({ saldoVisto: '99000.00', retencion: 'reteica' });
  const mala = retuvo({ saldoVisto: '98000.00', retencion: 'reteica', monto: '2000.00' });
  await pagado(beto.llamar, c.companiaId, ica);
  await pagado(beto.llamar, c.companiaId, mala);
  const contado = conteo({ efectivo: '95000.00', transferencia: '1000.00' });
  expect(cerrada(await cerrar(beto.llamar, caja, contado))).toBe(true);
  for (const id of [de1000, mala.pagoId])
    expect((await anularle(anula.llamar, c.companiaId, id)).estado).toBe(200);
  sinFuga(await anular(anula.llamar, reserva, 'pagos', mal.movimientoId), 200, 'anular');
  // Archivada y sin el rol: su nombre sigue, y el informe no se cae.
  await consultar(
    `WITH s AS MATERIALIZED (SELECT set_config('session_replication_role', 'replica', true) AS v)
     UPDATE companias SET archivada = true WHERE id = $1 AND (SELECT v FROM s) = 'replica'`,
    [c.companiaId],
  );
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [beto.miembroId]);

  const [total, cajas, suya] = [
    await resumen(mira.llamar),
    await lista(mira.llamar),
    await detalle(mira.llamar, caja),
  ];
  cuadra(suya);
  expect(de(suya.medios, 'transferencia')).toBe('0 1000 0 -1000 0 0 0');
  expect(de(suya.medios, 'efectivo')).toBe('45000 0 0 -45000 0 0 0');
  expect(suyo(total, beto).medios).toEqual(suya.medios);
  expect(total.retenciones).toEqual([
    {
      empresa: {
        companiaId: c.companiaId,
        nit: expect.stringMatching(new RegExp(`^${String(c.nit)}-\\d$`)) as string,
        razonSocial: secreto.razonSocial,
      },
      ...{ retencion: 'reteica', cuantas: 2 },
      ...{ persona: suyo(total, beto).persona, vigente: '1000.00', anulado: '2000.00' },
    },
  ]);
  expect(suya.anulaciones).toMatchObject([
    { clase: 'pago', empresa: null },
    { clase: 'pago-empresa', empresa: secreto.razonSocial, reserva: null, monto: '1000.00' },
  ]);
  // Las retenciones sí dicen de qué empresa son, para cotejarlas con su certificado: nada más la nombra así.
  const todo = JSON.stringify([{ ...total, retenciones: [] }, cajas, suya]);
  const registro = registroDesde(marca);
  for (const dato of [
    ...[reserva, c.companiaId, String(c.nit), secreto.correo, f.huespedId, f.telefono],
    ...['Zunilda', 'Reservadísimo', agua.movimientoId, hotelA.sedeId, hotelA.empresaId],
    ...[ana, beto, mira, anula].map((e) => e.cuentaId),
  ]) {
    expect(todo).not.toContain(dato);
    expect(registro).not.toContain(dato);
  }
  expect(registro).not.toContain(mira.token);
});
