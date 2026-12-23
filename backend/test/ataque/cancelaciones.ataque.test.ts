import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { sinFuga } from './apoyo-disponibilidad';
import { consultar, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import {
  conToken,
  despedir,
  type Empleado,
  enVenta,
  recepcionistas,
  RESERVAS,
  vendida,
} from './apoyo-reservas';
import { como, restaurarHoteles } from './apoyo-sedes';
import { deLaApp, ipNueva, pedir, type Respuesta, usarIpsDesde } from './cliente';

/** Buscar, consultar y cancelar lo que no es de uno (#95): otra empresa, otra sede, sin permiso y entradas hostiles. */
const { hotelA, hotelB } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let enPlaya: Llamar;
let enB: Llamar;
let mia: string;
let numero: number;

usarIpsDesde(40);
/** Lo cancelado apunta a su reserva y la estadía a lo cancelado: se van antes de restaurar los hoteles. */
const limpiar = async (): Promise<void> => {
  const empresas = [[hotelA.empresaId, hotelB.empresaId]];
  await consultar('DELETE FROM estadias WHERE empresa_id = ANY($1)', empresas);
  await consultar('DELETE FROM cancelaciones WHERE empresa_id = ANY($1)', empresas);
  await restaurarHoteles();
};
beforeAll(async () => {
  await limpiar();
  const { tipoId } = await enVenta(await como('dueno'), 1);
  personal = await recepcionistas(6);
  enPlaya = (await recepcionistas(1, 'hotelA', hotelA.sedeSinRol))[0]!.llamar;
  enB = (await recepcionistas(1, 'hotelB'))[0]!.llamar;
  const v = await vendida(personal[0]!.llamar, tipoId);
  [mia, numero] = [v.p.reservaId, v.numero];
});
afterAll(async () => {
  await despedir();
  await limpiar();
});

const BIEN = { motivo: 'huesped', penalidadVista: '0.00' };
const ruta = (id: string) => `${RESERVAS}/${id}/cancelacion`;
const porNumero = (n: unknown) => `${RESERVAS}/numero/${String(n)}`;
const tresRutas = async (llamar: Llamar, id = mia, n = numero): Promise<Respuesta[]> => [
  await llamar('GET', porNumero(n)),
  await llamar('GET', ruta(id)),
  await llamar('POST', ruta(id), BIEN),
];
/** Lo vendido, lo cancelado y lo anotado en los dos hoteles, como superusuario. */
const foto = () =>
  consultar(
    `${['estadias', 'cancelaciones', 'reservas'].map((t) => `SELECT to_jsonb(x)::text AS fila FROM ${t} x`).join(' UNION ALL ')}
      UNION ALL SELECT id::text FROM plataforma.outbox WHERE tipo LIKE 'reservas.%' ORDER BY 1`,
    [],
  );
async function sinCambios(trabajo: () => Promise<void>): Promise<void> {
  const antes = await foto();
  await trabajo();
  expect(await foto()).toEqual(antes);
}

describe('lo que no es de uno', () => {
  it('desde otra empresa o desde otra sede: el mismo 404 que una inventada, y sigue en pie', () =>
    sinCambios(async () => {
      for (const llamar of [enB, enPlaya]) {
        const ajenas = await tresRutas(llamar);
        const inventadas = await tresRutas(llamar, randomUUID(), 999_999);
        ajenas.forEach((r, i) => {
          sinFuga(r, 404, 'ajena');
          expect(r.json).toEqual(inventadas[i]!.json);
        });
      }
    }));

  it('con el token de una sede y la cabecera de otra, de otra empresa o rara: 403', () =>
    sinCambios(async () => {
      for (const sede of [
        hotelA.sedeSinRol,
        hotelB.sedeId,
        randomUUID(),
        '',
        `${hotelA.sedeId},${hotelB.sedeId}`,
      ])
        for (const r of await tresRutas(conToken(personal[1]!.token, sede))) sinFuga(r, 403, sede);
    }));

  it('sin token, con uno falsificado o solo con la cookie: 401', () =>
    sinCambios(async () => {
      const [cabeza, cuerpo] = personal[0]!.token.split('.');
      const sueltos: Record<string, string>[] = [
        {},
        { Authorization: `Bearer ${cabeza}.${cuerpo}.AAAA` },
        { ...deLaApp(), Cookie: '__Host-gesthor_sesion=x' },
      ];
      for (const suelto of sueltos) {
        const llamar: Llamar = (metodo, donde, c) =>
          pedir(metodo, donde, {
            cuerpo: c,
            cabeceras: { ...suelto, 'X-Gesthor-Sede': hotelA.sedeId },
            desde: ipNueva(),
          });
        for (const r of await tresRutas(llamar)) sinFuga(r, 401, 'sin sesión');
      }
    }));

  it('ama de llaves, mantenimiento y contador: 403 en las tres', () =>
    sinCambios(async () => {
      const { llamar, miembroId } = personal[2]!;
      for (const rol of ['ama-de-llaves', 'mantenimiento', 'contador', 'recepcion']) {
        await consultar('UPDATE roles_sede SET rol = $2 WHERE miembro_id = $1', [miembroId, rol]);
        if (rol === 'recepcion') sinFuga(await llamar('GET', ruta(mia)), 200, rol);
        else for (const r of await tresRutas(llamar)) sinFuga(r, 403, rol);
      }
    }));
});

describe('entradas hostiles', () => {
  it('números e ids que no lo son: 404 sin llegar a la base', () =>
    sinCambios(async () => {
      const { llamar } = personal[3]!;
      for (const n of [
        '0',
        '-1',
        '01001',
        '1001.0',
        '1e3',
        '2147483648',
        '99999999999999999999',
        '%27%20OR%201=1--',
        '1001%00',
        '1001%0A',
        '%EF%BC%91001',
        '..%2F..',
      ])
        sinFuga(await llamar('GET', porNumero(n)), 404, n);
      for (const id of ['x', '1001', `${mia}%00`, `${mia}'--`, '__proto__', `{${mia}}`]) {
        sinFuga(await llamar('GET', ruta(id)), 404, id);
        sinFuga(await llamar('POST', ruta(id), BIEN), 404, id);
      }
      sinFuga(await llamar('GET', porNumero('%E0%A4%A')), 400, 'porcentaje roto');
    }));

  it('cuerpos rotos, con campos de más, tipos cambiados o enormes: 4xx y nada cambia', () =>
    sinCambios(async () => {
      const malos: unknown[] = [
        ...[null, [], 'x', {}, [BIEN], { motivo: 'huesped' }, { penalidadVista: '0.00' }],
        ...['HOTEL', 'no_show', '', null, ['hotel'], { a: 1 }, 'x'.repeat(5000)].map((motivo) => ({
          ...BIEN,
          motivo,
        })),
        ...[
          0,
          null,
          '0',
          '0.0',
          '-0.00',
          '0.000',
          ' 0.00',
          '0,00',
          'NaN',
          '0e0',
          '٠.٠٠',
          ['0.00'],
        ].map((penalidadVista) => ({ ...BIEN, penalidadVista })),
        ...['penalidad', 'empresaId', 'sedeId', 'reservaId', 'estado', 'cuentaId'].map((c) => ({
          ...BIEN,
          [c]: '0.00',
        })),
      ];
      const crudos = [
        '{',
        '{"motivo":"huesped","penalidadVista":"0.00","__proto__":{"x":1}}',
        '"'.padEnd(300_000, 'a'),
      ];
      let i = 0;
      for (const crudo of [...malos.map((m) => JSON.stringify(m)), ...crudos]) {
        const { token } = personal[(i += 1) % personal.length]!;
        const cabeceras = { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId };
        const r = await pedir('POST', ruta(mia), { crudo, cabeceras, desde: ipNueva() });
        expect([400, 413], `${crudo.slice(0, 80)} ${r.texto}`).toContain(r.estado);
        sinFuga(r, r.estado, crudo.slice(0, 80));
      }
    }));
});

it('nada de esto dejó errores del servidor en el registro', () =>
  expect(registroDesde(marca)).not.toMatch(/"level":(50|60)/));
