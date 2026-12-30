import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { APELLIDO, alojado, limpiarFirmas, quienFirma, sinFirmar } from './apoyo-firmas';
import { consultar } from './apoyo-habitaciones';
import { ponerContacto } from './apoyo-huespedes';
import { limpiasEnVenta } from './apoyo-llegadas';
import { despedir, recepcionistas } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import {
  accesoDe,
  conIds,
  conTokenEn,
  limpiarSoporte,
  type Operador,
  persona,
  rutasDelContrato,
  visita,
} from './apoyo-soporte';
import { usarIpsDesde } from './cliente';

/** Entrar como el hotel (#118, ADR-0044): qué se ve y qué no. */
const { hotelA, hotelB } = inject('entorno');
/** Las que soporte puede leer, por su dirección en el contrato, y si llevan un dato propio. */
const ABIERTAS = [
  'mi-acceso',
  'sedes',
  'habitaciones',
  'habitaciones/estados',
  'habitaciones/importaciones/ultima',
  'habitaciones/importaciones/{importacionId}',
  'tarifas',
  'politicas',
  'disponibilidad',
  'calendario',
  'reservas',
  'reservas/{reservaId}',
  'reservas/numero/{numero}',
  'grupos',
  'grupos/{grupoId}',
  'reservas/{reservaId}/folio',
  'reservas/{reservaId}/folio/traslados',
  'folios/sin-garantia',
  'caja',
  'caja/turnos',
  'caja/turnos/{turnoId}',
  'cierre-dia',
  'informes/ocupacion',
  'informes/caja',
  'informes/caja/turnos',
  'informes/caja/turnos/{turnoId}',
  'limpieza/reparto',
].map((ruta) => `/api/v1/${ruta}`);
const PUBLICAS =
  /^\/api\/v1\/(salud|sesion$|sesion\/(renovar|cerrar|pin|segundo-factor)|empresas\/registro|invitaciones|oferta$|conversion|internas|webhooks)/;

let op: Operador;
let reservaId: string;
let huesped: { huespedId: string; telefono: string };

usarIpsDesde(57088);
beforeAll(async () => {
  await limpiarFirmas();
  const t = await limpiasEnVenta(await como('dueno'), 3);
  const [rosa] = await recepcionistas(1);
  const huespedId = await quienFirma(await ponerContacto('hotelA'), 'Wqxsoporte');
  reservaId = (await alojado(rosa!.llamar, t.tipoId, t.ids[0]!, huespedId)).id;
  const [fila] = await consultar<{ telefono: string }>(
    'SELECT telefono FROM huespedes WHERE id = $1',
    [huespedId],
  );
  huesped = { huespedId, telefono: fila!.telefono };
  op = await persona();
});
afterAll(async () => {
  await limpiarSoporte(op ? [op] : []);
  await despedir();
  await limpiarFirmas();
});
const fechas = '?desde=2026-12-01&hasta=2026-12-20';
const consulta = (ruta: string): string => {
  if (/informes\/(ocupacion|caja|caja\/turnos)$/.test(ruta)) return fechas;
  if (/calendario$/.test(ruta)) return '?noches=14';
  if (/\/caja\/turnos$/.test(ruta)) return '?estado=abiertas';
  if (/disponibilidad$/.test(ruta)) return '?entrada=2027-02-01&salida=2027-02-03&personas=2';
  return '';
};

describe('qué puede hacer', () => {
  it('de todo el contrato, solo responde la lista; lo demás es 403 y no cambia nada', () =>
    sinFirmar(async () => {
      const { llamar } = await visita(op, hotelA);
      const rutas = rutasDelContrato().filter(({ plantilla }) => !PUBLICAS.test(plantilla));
      expect(rutas.length).toBeGreaterThan(100);
      const abiertas: string[] = [];
      for (const { metodo, plantilla } of rutas) {
        const ruta = conIds(plantilla, { reservaId, numero: '1' });
        const r = await llamar(metodo, ruta + consulta(ruta), metodo === 'GET' ? undefined : {});
        if (r.json?.codigo === 'soporte.no_permitido') {
          expect(r.estado, plantilla).toBe(403);
          continue;
        }
        expect([200, 404], `${metodo} ${plantilla}: ${r.texto}`).toContain(r.estado);
        abiertas.push(`${metodo} ${plantilla}`);
      }
      expect(abiertas.sort()).toEqual(ABIERTAS.map((ruta) => `GET ${ruta}`).sort());
    }));

  it('en ninguna aparece el huésped: ni nombre, ni celular, ni su id', async () => {
    const { llamar } = await visita(op, hotelA);
    const datos = [APELLIDO, 'Wqxsoporte', huesped.telefono.slice(-10)];
    const suya = await llamar('GET', `/api/v1/reservas/${reservaId}`);
    expect(suya.estado, suya.texto).toBe(200);
    for (const plantilla of ABIERTAS) {
      const ruta = conIds(plantilla, { reservaId });
      const { texto, estado } = await llamar('GET', ruta + consulta(ruta));
      expect([200, 404], `${plantilla}: ${texto}`).toContain(estado);
      for (const dato of datos) expect(texto, plantilla).not.toContain(dato);
    }
    // Quien sí es del hotel lo ve: la prueba busca donde debe.
    const dueno = await como('dueno');
    expect((await dueno('GET', `/api/v1/reservas/${reservaId}`)).texto).toContain(APELLIDO);
  });

  it('con la sede de otro hotel: 403; mi-acceso trae las del que mira, con el rol soporte', async () => {
    const { token, llamar } = await visita(op, hotelA);
    for (const sedeId of [hotelB.sedeId, op.hotel.sedeId]) {
      const r = await conTokenEn(token, sedeId)('GET', '/api/v1/habitaciones');
      expect([r.estado, r.json?.codigo]).toEqual([403, 'acceso.denegado']);
    }
    const acceso = await llamar('GET', '/api/v1/mi-acceso');
    const sedes = acceso.json!.sedes as { sedeId: string; rol: string }[];
    expect(new Set(sedes.map((s) => s.rol))).toEqual(new Set(['soporte']));
    expect(sedes.map((s) => s.sedeId)).toContain(hotelA.sedeId);
    expect(sedes.map((s) => s.sedeId)).not.toContain(op.hotel.sedeId);
    expect(acceso.json).toMatchObject({ esDueno: false, miembroId: accesoDe(token) });
  });
});
