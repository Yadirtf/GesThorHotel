import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cerrar as cerrarCaja, conCaja, conteo } from './apoyo-caja';
import { limpiarCierres, reservada } from './apoyo-cierre';
import { cargar, desdeHoy, pago, pagarSinAbrir } from './apoyo-folios';
import { alojado, APELLIDO, firmada, limpiarFirmas, quienFirma } from './apoyo-firmas';
import { crear, habitaciones, pedidoGrupo } from './apoyo-grupos';
import { consultar } from './apoyo-habitaciones';
import { ponerContacto } from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { alojada, limpiasEnVenta } from './apoyo-llegadas';
import { pagado as cobrar, retuvo } from './apoyo-pagar-compania';
import { fiarle } from './apoyo-pagos-compania';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { limpiarSoporte, type Operador, persona, visita } from './apoyo-soporte';
import { fiada, limpiarTraslados } from './apoyo-traslados';
import { usarIpsDesde } from './cliente';

/** Que soporte no vea al huésped donde de verdad está (#118): cada pantalla con sus datos, no con un 404. */
const { hotelA } = inject('entorno');
const hoy = (dias = 0) =>
  new Date(Date.now() - 5 * 3_600_000 + dias * 86_400_000).toISOString().slice(0, 10);
let op: Operador;
let dueno: Llamar;
/** Todo lo que dice quién es: nombres, celulares, ids de ficha y el contacto de la empresa. */
let secretos: string[];
let rutas: Record<string, string>;

usarIpsDesde(63_300);
beforeAll(async () => {
  await limpiarFirmas();
  await limpiarCierres();
  dueno = await como('dueno');
  const t = await limpiasEnVenta(dueno, 8);
  const { llamar } = (await recepcionistas(1))[0]!;
  const leido = await ponerContacto('hotelA');
  const aloja = await quienFirma(leido, 'Alojadoqx');
  const responde = await quienFirma(leido, 'Respondeqx');
  const falta = await quienFirma(leido, 'Faltoqx');
  const debe = await quienFirma(leido, 'Debeqx');

  const suya = await alojado(llamar, t.tipoId, t.ids[0]!, aloja);
  await firmada(llamar, suya, { tipo: 'nombre', nombre: `Alojadoqx ${APELLIDO}` });
  const turnoId = await conCaja(llamar);
  expect((await cargar(llamar, suya.id)).estado).toBeLessThan(300);
  const pagado = pago({ monto: '100000.00', saldoVisto: '245000.00' });
  const cobro = await pagarSinAbrir(llamar, suya.id, pagado);
  expect(cobro.estado, cobro.texto).toBeLessThan(300);
  // Una caja cerrada, que es la que cuenta el informe, y otra abierta.
  const cierre = await cerrarCaja(llamar, turnoId, conteo({ efectivo: '150000.00' }));
  expect(cierre.estado, cierre.texto).toBe(200);
  const abierta = await conCaja(llamar);
  const companiaId = await fiada();
  await fiarle(companiaId, suya.id, '1000');
  await cobrar(dueno, companiaId, retuvo({ monto: '100.00', saldoVisto: '1000.00' }));

  const grupo = pedidoGrupo(habitaciones(t.tipoId, 2), { responsableId: responde });
  const vendido = await crear(llamar, grupo);
  expect(vendido.estado, vendido.texto).toBe(201);
  const deEmpresa = pedidoGrupo(habitaciones(t.tipoId, 2), { companiaId });
  const suGrupo = await crear(llamar, deEmpresa);
  expect(suGrupo.estado, suGrupo.texto).toBe(201);
  await desdeHoy(llamar, t.tipoId, { huespedId: debe });
  // Anoche no llegó uno, y otro sigue adentro con la salida vencida.
  const noLlego = await reservada(hotelA.empresaId, t.ids[6]!);
  const noSalio = await reservada(hotelA.empresaId, t.ids[7]!, -3, 1);
  await consultar('UPDATE reservas SET huesped_id = $2 WHERE id = ANY($1)', [
    [noLlego, noSalio],
    falta,
  ]);
  await alojada(llamar, noSalio, { yaEstaba: true, huespedId: falta });

  const fichas = await consultar<{ telefono: string }>(
    'SELECT telefono FROM huespedes WHERE id = ANY($1)',
    [[aloja, responde, falta, debe]],
  );
  const [empresa] = await consultar<{ correo: string; nit: string }>(
    'SELECT correo, nit FROM companias WHERE id = $1',
    [companiaId],
  );
  secretos = [
    ...[APELLIDO, 'Alojadoqx', 'Respondeqx', 'Faltoqx', 'Debeqx', aloja, responde, falta, debe],
    ...fichas.map((f) => f.telefono.slice(-10)),
    ...[empresa!.correo, empresa!.nit],
  ];
  const [{ numero }] = (await consultar<{ numero: number }>(
    'SELECT numero FROM reservas WHERE id = $1',
    [suya.id],
  )) as [{ numero: number }];
  const dias = `desde=${hoy(-5)}&hasta=${hoy()}`;
  rutas = {
    calendario: `calendario?desde=${hoy(-2)}&noches=14`,
    reservas: 'reservas',
    reserva: `reservas/${suya.id}`,
    'por número': `reservas/numero/${numero}`,
    grupos: 'grupos',
    grupo: `grupos/${grupo.grupoId}`,
    'grupo de empresa': `grupos/${deEmpresa.grupoId}`,
    folio: `reservas/${suya.id}/folio`,
    traslados: `reservas/${suya.id}/folio/traslados`,
    'sin garantía': 'folios/sin-garantia',
    cierre: 'cierre-dia',
    estados: 'habitaciones/estados',
    reparto: 'limpieza/reparto',
    caja: 'caja',
    turnos: 'caja/turnos?estado=abiertas',
    turno: `caja/turnos/${turnoId}`,
    'turno abierto': `caja/turnos/${abierta}`,
    ocupación: `informes/ocupacion?${dias}`,
    'informe de caja': `informes/caja?${dias}`,
    'turnos del informe': `informes/caja/turnos?${dias}`,
    'turno del informe': `informes/caja/turnos/${turnoId}`,
  };
  op = await persona();
});
afterAll(async () => {
  await limpiarSoporte(op ? [op] : []);
  await despedir();
  await limpiarTraslados();
  await limpiarCierres();
  await limpiarFirmas();
  await restaurarHoteles();
});
const visto = (texto: string) => secretos.filter((s) => texto.includes(s));

describe('el huésped, donde de verdad está', () => {
  it('todas las pantallas responden 200 con lo del hotel y sin un solo dato suyo', async () => {
    const { llamar } = await visita(op, hotelA);
    const conNombre: string[] = [];
    const conNit: string[] = [];
    for (const [pantalla, ruta] of Object.entries(rutas)) {
      const r = await llamar('GET', `/api/v1/${ruta}`);
      expect(r.estado, `${pantalla}: ${r.texto}`).toBe(200);
      expect(visto(r.texto), pantalla).toEqual([]);
      expect(r.cabeceras['cache-control'], pantalla).toBe('no-store');
      const suyo = await dueno('GET', `/api/v1/${ruta}`);
      if (suyo.texto.includes(secretos.at(-1)!)) conNit.push(pantalla);
      if (suyo.texto.includes(APELLIDO)) conNombre.push(pantalla);
      // Lo mismo, menos el nombre: si faltan filas, soporte no podría ayudar.
      if (r.json?.reservas) expect(r.json.reservas, pantalla).toHaveLength(largo(suyo.json));
    }
    // El hotel sí lo ve ahí: la prueba busca donde debe.
    expect(conNombre).toEqual(
      expect.arrayContaining(['calendario', 'reservas', 'reserva', 'grupos', 'grupo', 'cierre']),
    );
    expect(conNombre).toContain('sin garantía');
    expect(conNit).toEqual(expect.arrayContaining(['grupo de empresa', 'informe de caja']));
  });

  it('mezclado con el dueño en las mismas conexiones: a él nunca le falta, a soporte nunca le llega', async () => {
    const { llamar } = await visita(op, hotelA);
    const ruta = `/api/v1/${rutas.reserva}`;
    const rs = await Promise.all(
      Array.from({ length: 40 }, async (_, i) => {
        const deSoporte = i % 2 === 0;
        const r = await (deSoporte ? llamar : dueno)('GET', ruta);
        return [deSoporte, r.estado, r.texto.includes(APELLIDO)] as const;
      }),
    );
    for (const [deSoporte, estado, conDatos] of rs)
      expect([estado, conDatos]).toEqual([200, !deSoporte]);
  });

  it('las que sí lo muestran están cerradas, también con sus ids reales', async () => {
    const { llamar } = await visita(op, hotelA);
    const [ficha] = secretos.slice(5);
    for (const [metodo, ruta, cuerpo] of [
      ['GET', `${rutas.reserva}/llegada`],
      ['GET', `${rutas.reserva}/llegada/hoja`],
      ['GET', `huespedes/${ficha}`],
      ['GET', `reservas/de-huesped/${ficha}`],
      ['POST', 'huespedes/busquedas', { texto: APELLIDO }],
      ['GET', `auditoria?desde=${hoy()}&hasta=${hoy()}`],
      ['GET', 'equipo'],
      ['GET', 'cartera'],
      ['POST', 'companias/busquedas', { texto: 'a' }],
    ] as const) {
      const r = await llamar(metodo, `/api/v1/${ruta}`, cuerpo);
      expect([r.estado, r.json?.codigo], ruta).toEqual([403, 'soporte.no_permitido']);
      expect(visto(r.texto), ruta).toEqual([]);
    }
  });
});
const largo = (json: Record<string, unknown> | null): number =>
  ((json?.reservas ?? []) as unknown[]).length;
