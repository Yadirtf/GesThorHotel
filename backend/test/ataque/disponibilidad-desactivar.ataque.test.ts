import { randomUUID } from 'node:crypto';
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  comoRol,
  dia,
  enDias,
  fotoReservas,
  FUGA_RESERVAS,
  libres,
  sinFuga,
  tipoCon,
  type TipoSembrado,
  vender,
} from './apoyo-disponibilidad';
import { consultar, estados, FUGA, HABITACIONES, registroDesde } from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { como, restaurarHoteles } from './apoyo-sedes';
import { cuerpoDe } from './apoyo-tarifas';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Sacar del inventario una habitación ya vendida (#73): 409 sin decir cuándo ni para quién. */
const { hotelA, hotelB } = inject('entorno');
const enCentro = { empresaId: hotelA.empresaId, sedeId: hotelA.sedeId };
const marca = registroDesde().length;
let llamar: Llamar;
let mio: TipoSembrado;
let vendida: string;
let estadia: string;

usarIpsDesde(85);
beforeEach(async () => {
  await restaurarHoteles();
  llamar = await como('administrador');
  mio = await tipoCon(llamar, 2);
  vendida = mio.ids[0]!;
  estadia = await vender(enCentro, vendida);
});
afterAll(restaurarHoteles);

const apagar = (id: string) => `${HABITACIONES}/${id}/desactivar`;
const aLaVez = (pedir: (i: number) => Promise<Respuesta>, n = 20) =>
  Promise.all(Array.from({ length: n }, (_, i) => pedir(i)));

function rechazo(r: Respuesta, esperado: string): void {
  sinFuga(r, 409, esperado);
  expect(codigo(r)).toBe(esperado);
  for (const dato of [estadia, vendida, dia(10), dia(12), hotelA.empresaId, hotelA.sedeId]) {
    expect(r.texto).not.toContain(dato);
  }
}

describe('habitación vendida', () => {
  it('desactivarla: 409 habitacion.con_reservas sin fechas ni ids, y sigue activa', async () => {
    const antes = await fotoReservas();
    rechazo(await llamar('POST', apagar(vendida)), 'habitacion.con_reservas');
    rechazo(await llamar('POST', apagar(vendida.toUpperCase())), 'habitacion.con_reservas');
    expect(await fotoReservas()).toEqual(antes);
  });

  it('veinte a la vez: todas 409 y sigue activa; la libre se apaga una vez y responde igual', async () => {
    const antes = await fotoReservas();
    const rs = await aLaVez(() => llamar('POST', apagar(vendida)));
    for (const r of rs) rechazo(r, 'habitacion.con_reservas');
    expect(await fotoReservas()).toEqual(antes);
    const otras = await aLaVez(() => llamar('POST', apagar(mio.ids[1]!)));
    expect(estados(otras)).toEqual({ 204: 20 });
    expect(libres(await llamar('GET', enDias()))).toEqual({ [mio.tipoId]: 0 });
  });

  it('eliminarla: 409 con_historia, también veinte a la vez y con noches ya pasadas', async () => {
    await vender(enCentro, mio.ids[1]!, -5, -3);
    const antes = await fotoReservas();
    for (const id of mio.ids) {
      const rs = await aLaVez(() => llamar('DELETE', `${HABITACIONES}/${id}`), 10);
      for (const r of rs) rechazo(r, 'habitacion.con_historia');
    }
    expect(await fotoReservas()).toEqual(antes);
    // Solo noches pasadas: ya no hay a quién fallarle.
    expect((await llamar('POST', apagar(mio.ids[1]!))).estado).toBe(204);
  });

  it('colar el estado por PATCH o por el cuerpo no la apaga', async () => {
    const antes = await fotoReservas();
    const ruta = `${HABITACIONES}/${vendida}`;
    for (const cuerpo of [
      { estado: 'inactiva' },
      { numero: 'X1', estado: 'inactiva' },
      { sedeId: hotelA.sedeSinRol },
    ]) {
      sinFuga(await llamar('PATCH', ruta, cuerpo), 400, JSON.stringify(cuerpo));
    }
    const forzado = await llamar('POST', `${apagar(vendida)}?forzar=1`, { forzar: true });
    expect([400, 409]).toContain(forzado.estado);
    expect(await fotoReservas()).toEqual(antes);
  });

  it('desde otra sede u otra empresa: el mismo 404 que una inventada; recepción, 403', async () => {
    const antes = await fotoReservas();
    for (const ajeno of [
      await como('dueno', 'hotelA', hotelA.sedeSinRol),
      await como('dueno', 'hotelB', hotelB.sedeId),
    ]) {
      const mismos = async (metodo: string, ruta: (id: string) => string) => {
        const [r, inventada] = [
          await ajeno(metodo, ruta(vendida)),
          await ajeno(metodo, ruta(randomUUID())),
        ];
        sinFuga(r, 404, metodo);
        expect(cuerpoDe(r)).toEqual(cuerpoDe(inventada));
      };
      await mismos('POST', apagar);
      await mismos('DELETE', (id) => `${HABITACIONES}/${id}`);
    }
    sinFuga(await (await como('recepcion'))('POST', apagar(vendida)), 403, 'recepción');
    expect(await fotoReservas()).toEqual(antes);
  });

  it('desactivar mientras una venta está sin confirmar: espera y da 409', async () => {
    const id = mio.ids[1]!;
    let respuesta: Promise<Respuesta> | undefined;
    await comoRol({ empresaId: hotelA.empresaId, activa: hotelA.sedeId }, async (c) => {
      await c.query('SELECT id FROM habitaciones WHERE id = $1 FOR SHARE', [id]);
      // Otra reserva de la sede: cada una ocupa una sola habitación. La política ya la puso la primera venta.
      await c.query(
        `WITH r AS (
           INSERT INTO reservas (empresa_id, sede_id, id, numero, tipo_id, personas, politica)
           VALUES ($1, $2, gen_random_uuid(), 1001, $6, 1, 1) RETURNING id)
         INSERT INTO estadias (empresa_id, sede_id, id, habitacion_id, entrada, salida, reserva_id)
         SELECT $1, $2, gen_random_uuid(), $3, $4, $5, id FROM r`,
        [hotelA.empresaId, hotelA.sedeId, id, dia(0), dia(1), mio.tipoId],
      );
      respuesta = llamar('POST', apagar(id));
      await new Promise((seguir) => setTimeout(seguir, 500));
    });
    sinFuga(await respuesta!, 409, 'venta en curso');
    const [h] = await consultar<{ estado: string }>(
      'SELECT estado FROM habitaciones WHERE id = $1',
      [id],
    );
    expect(h?.estado).toBe('activa');
  });

  it('el registro no guarda fechas, ids de estadía ni nombres del disparador', () => {
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(FUGA_RESERVAS);
    expect(registro).not.toMatch(/"level":(50|60)/);
  });
});
