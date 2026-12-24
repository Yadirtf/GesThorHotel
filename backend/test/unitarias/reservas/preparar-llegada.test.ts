import { describe, expect, it } from 'vitest';
import { llegadasEnMemoria } from './llegadas-en-memoria';
import { ANA, quien, RETIRADO, uuid } from './reservas-en-memoria';

const [HOY, AYER, PASADO] = ['2026-12-22', '2026-12-21', '2026-12-24'];

async function ver(sede: ReturnType<typeof llegadasEnMemoria>, id: string, soloVigentes = false) {
  const r = await sede.preparar.ejecutar(quien, id, soloVigentes);
  return r.ok ? r.valor : r.error.codigo;
}

/** Lo que recepción mira antes de entregar la llave (#98). */
describe('antes del check-in', () => {
  it('dice si la habitación está lista y a cuáles otras puede pasar', async () => {
    const sede = llegadasEnMemoria();
    const id = sede.vender(101, HOY, PASADO, ANA);
    sede.salidas.push({ habitacionId: uuid(101), salida: HOY });
    sede.marcas.set(uuid(101), { estado: 'limpia', marcadaEn: new Date('2026-12-21T15:00:00Z') });
    expect(await ver(sede, id)).toMatchObject({
      ...{ version: 1, huespedId: ANA, hayMas: false },
      habitacion: { numero: '101', estado: 'limpia', lista: false },
      // Primero la de su tipo, aunque también quepan en la otra.
      otras: [
        { numero: '102', tipo: 'Doble' },
        { numero: '201', tipo: 'Suite' },
      ],
    });
    sede.vender(102, HOY, PASADO);
    sede.marcas.set(uuid(201), { estado: 'sucia', marcadaEn: null });
    expect(await ver(sede, id)).toMatchObject({ otras: [] });
  });

  it('desde el día siguiente, o si ya llegó, no ofrece otras', async () => {
    const sede = llegadasEnMemoria();
    const deAyer = sede.vender(101, AYER, PASADO, ANA);
    expect(await ver(sede, deAyer)).toMatchObject({ habitacion: { lista: true }, otras: [] });
    const id = sede.vender(102, HOY, PASADO, ANA);
    const pedido = { reservaId: id, llegadaId: uuid(9001), huespedId: null };
    await sede.registrar.ejecutar(quien, { ...pedido, versionVista: 1, yaEstaba: false });
    expect(await ver(sede, id)).toMatchObject({ version: 2, huespedId: null, otras: [] });
  });

  it('una terminada no dice de quién era si retiró su permiso, y con PIN no se encuentra', async () => {
    const sede = llegadasEnMemoria();
    const id = sede.vender(101, '2026-12-10', '2026-12-12', RETIRADO);
    expect(await ver(sede, id)).toMatchObject({ huespedId: null, reserva: { huesped: null } });
    expect(await ver(sede, id, true)).toBe('reserva.no_encontrada');
    expect(await ver(sede, uuid(1))).toBe('reserva.no_encontrada');
  });
});
