import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { avisar } from './apoyo-avisos-wompi';
import { consultar, registroDesde } from './apoyo-habitaciones';
import { duenaDeHotelNuevo, hotelDe, sociaDe } from './apoyo-hotel-nuevo';
import { quitarOperadores } from './apoyo-oferta';
import {
  abrir,
  confirmar,
  duenaNueva,
  FUGA_COBROS,
  fotoOrden,
  hechosDe,
  ordenConPago,
  publicarVenta,
  rechaza,
  transaccion,
  type Venta,
  ver,
} from './apoyo-ordenes-plan';
import { usarIpsDesde } from './cliente';

/** Avisos de Wompi sin sesión (#76, ADR-0021): solo cambia la orden lo que Wompi confirme al preguntarle. */
const { secretoBorde } = inject('entorno');
const PAGADA = ['cobros.orden-pagada'];
let venta: Venta;
let t: string;
let marca: number;
const estadoDe = async (ordenId: string) => (await ver(t, ordenId)).json?.estado;

usarIpsDesde(60);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
  venta = await publicarVenta();
});
beforeEach(async () => {
  t = await duenaNueva();
});
afterAll(async () => {
  await quitarOperadores();
});

describe('el aviso', () => {
  it('paga la orden sin sesión, aunque quien pagó ya no sea dueña, y queda a su nombre', async () => {
    const { token: otra, cuentaId } = await duenaDeHotelNuevo();
    t = await sociaDe(otra);
    const { ordenId, referencia } = await ordenConPago(otra, venta);
    await consultar('UPDATE miembros SET es_dueno = false WHERE cuenta_id = $1', [cuentaId]);
    rechaza(await ver(otra, ordenId), 403, 'ya no es dueña');
    const r = await avisar(transaccion('APPROVED', referencia));
    expect([r.estado, r.json]).toEqual([200, { resultado: 'atendido' }]);
    expect(r.cabeceras['cache-control']).toBe('no-store');
    expect(await estadoDe(ordenId)).toBe('pagada');
    expect(await hechosDe(ordenId)).toEqual(PAGADA);
    const [hecho] = await consultar<Record<string, string>>(
      `SELECT o.empresa_id, (o.usuario_id = r.cuenta_id)::text AS suyo FROM plataforma.outbox o
         JOIN plataforma.referencias_pago r ON r.referencia = $2 WHERE o.carga->>'ordenId' = $1`,
      [ordenId, referencia],
    );
    expect(hecho).toEqual({ empresa_id: hotelDe(t).empresaId, suyo: 'true' });
  });

  it('diez a la vez junto con la confirmación de la dueña: se paga una vez y sin errores', async () => {
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const id = transaccion('APPROVED', referencia);
    const avisos = Array.from({ length: 10 }, () => avisar(id));
    const rs = await Promise.all([...avisos, ...[1, 2, 3].map(() => confirmar(t, ordenId, id))]);
    expect(rs.map((r) => r.estado)).toEqual(Array<number>(13).fill(200));
    expect(await hechosDe(ordenId)).toEqual(PAGADA);
  });

  it('fuera de orden: devuelta y luego aprobada no paga; aprobada y luego devuelta anula', async () => {
    const uno = await ordenConPago(t, venta);
    const alReves = transaccion('VOIDED-APPROVED', uno.referencia);
    for (let i = 0; i < 3; i += 1) expect((await avisar(alReves)).estado).toBe(200);
    expect(await estadoDe(uno.ordenId)).toBe('pendiente');
    expect(await hechosDe(uno.ordenId)).toEqual([]);
    const dos = await ordenConPago(t, venta);
    const devuelta = transaccion('APPROVED-VOIDED', dos.referencia);
    for (let i = 0; i < 4; i += 1) expect((await avisar(devuelta)).estado).toBe(200);
    expect(await estadoDe(dos.ordenId)).toBe('anulada');
    expect(await hechosDe(dos.ordenId)).toEqual([...PAGADA, 'cobros.orden-anulada']);
  });

  it('otro monto u otra moneda no pagan; una referencia que no existe tampoco', async () => {
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const antes = await fotoOrden(ordenId);
    for (const centavos of ['0', '1', '14279999', '14280001', '9007199254740991'])
      expect((await avisar(transaccion('APPROVED', referencia, centavos))).estado).toBe(200);
    expect((await avisar(transaccion('USD-APPROVED', referencia))).estado).toBe(200);
    for (const ajena of [`gta-${'0'.repeat(32)}`, referencia.toUpperCase(), 'x']) {
      const r = await avisar(transaccion('APPROVED', ajena));
      expect([r.estado, r.json], ajena).toEqual([200, { resultado: 'desconocido' }]);
    }
    expect(await fotoOrden(ordenId)).toEqual(antes);
  });

  it('dos pagos de una orden cobrados en paralelo: pagada una vez y se avisa de devolver', async () => {
    const { ordenId, referencia } = await ordenConPago(t, venta);
    await avisar(transaccion('DECLINED', referencia));
    const segunda = await abrir(t, ordenId);
    const desde = registroDesde().length;
    const ids = [referencia, segunda].map((r) => transaccion('APPROVED', r));
    const rs = await Promise.all(ids.map(avisar));
    expect(rs.map((r) => r.estado)).toEqual([200, 200]);
    expect(await hechosDe(ordenId)).toEqual(PAGADA);
    await expect.poll(() => registroDesde(desde)).toMatch(/hay que devolverlo/);
  });

  // Con 200 el Worker no vuelve: si Wompi aún responde «en proceso», el pago de quien cerró la página se pierde.
  it('si Wompi todavía la da en proceso, pide insistir hasta que se decida', async () => {
    const { ordenId, referencia } = await ordenConPago(t, venta);
    const id = transaccion('PENDING-APPROVED', referencia);
    rechaza(await avisar(id), 503, 'en proceso');
    expect((await avisar(id)).json).toEqual({ resultado: 'atendido' });
    expect(await estadoDe(ordenId)).toBe('pagada');
  });

  it('con Wompi caído o sin conocerla pide insistir (503), y al volver paga', async () => {
    const { ordenId, referencia } = await ordenConPago(t, venta);
    rechaza(await avisar('no-existe'), 503, 'inexistente');
    const id = transaccion('CAIDA-APPROVED', referencia);
    rechaza(await avisar(id), 503, 'caído');
    expect(await estadoDe(ordenId)).toBe('pendiente');
    expect((await avisar(id)).json).toEqual({ resultado: 'atendido' });
    expect(await estadoDe(ordenId)).toBe('pagada');
  });
});

it('ni llaves, ni SQL, ni tablas en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FUGA_COBROS);
  expect(registroDesde(marca)).not.toContain(secretoBorde);
});
