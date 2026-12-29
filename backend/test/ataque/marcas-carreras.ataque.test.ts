import { setTimeout as esperar } from 'node:timers/promises';
import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { limpiasDe, type Limpias, pasar } from './apoyo-cambio-habitacion';
import { cambiosDe, cuadran, type Estado, marcar } from './apoyo-estados';
import { turnos } from './apoyo-folios';
import { estados, registroDesde } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { limpias } from './apoyo-llegadas';
import {
  CAMBIO,
  enBase,
  encargar,
  enviar,
  guardada,
  niega,
  NO_ESTA,
  pendiente,
  quedo,
} from './apoyo-marcas';
import { cambio, espera, persona, repartir } from './apoyo-reparto';
import { conToken, despedir, type Empleado, recepcionistas } from './apoyo-reservas';
import { quienesSalen, type QuienesSalen, salir } from './apoyo-salidas';
import { como } from './apoyo-sedes';
import { limpiarTraslados } from './apoyo-traslados';
import { type Respuesta, usarIpsDesde } from './cliente';

/** La marca que llega a la vez que otra cosa (#104): una sola aplicada y nunca limpia una usada. */
const { hotelA } = inject('entorno');
const marca = registroDesde().length;
let personal: Empleado[];
let rosa: Empleado;
let luz: Empleado;
let llaves: Empleado;
let salen: QuienesSalen;
let h: Limpias;
const alguien = turnos(() => personal);

usarIpsDesde(52224);
beforeAll(async () => {
  await limpiarTraslados();
  const dueno = await como('dueno');
  salen = await quienesSalen(dueno, 12);
  h = await limpiasDe(dueno, 45);
  personal = await recepcionistas(4);
  luz = await persona('camarera');
  llaves = await persona('ama-de-llaves');
});
beforeEach(async () => {
  // Cada caso con su cupo: 60 marcas por minuto y cuenta.
  rosa = await persona('camarera');
});
afterAll(async () => {
  await despedir();
  await limpiarTraslados();
});
const sucia = async (id: string) => {
  await limpias([id], 'sucia');
  await encargar(rosa, [id]);
  return pendiente(rosa.llamar, id);
};
const okO = (r: Respuesta, codigo: string) =>
  r.estado === 204 ? espera(r, 204) : niega(r, codigo);

describe('marca contra marca', () => {
  it('la misma veinte veces por varias redes: un solo cambio', async () => {
    const id = h.libre();
    const m = await sucia(id);
    const redes: Llamar[] = [1, 2, 3, 4].map(() => conToken(rosa.token, hotelA.sedeId));
    const rs = await Promise.all(
      Array.from({ length: 20 }, (_, i) => enviar(redes[i % 4]!, id, m)),
    );
    expect(estados(rs)).toEqual({ 204: 20 });
    expect((await enBase(id))?.cambio).toBe(m.operacionId);
    expect(await cambiosDe(id)).toHaveLength(1);
  });

  it('la misma en seis habitaciones a la vez: solo se aplica donde el cambio visto es ese', async () => {
    const ids = Array.from({ length: 6 }, () => h.libre());
    const [m] = await Promise.all([sucia(ids[0]!), ...ids.slice(1).map(sucia)]);
    const rs = await Promise.all(ids.map((id) => enviar(rosa.llamar, id, m)));
    expect(rs.map((r) => r.estado)).toEqual([204, 409, 409, 409, 409, 409]);
  });

  it('marcar y deshacer desordenados: termina en uno de los dos y los hechos cuadran', async () => {
    for (let i = 0; i < 6; i += 1) {
      const id = h.libre();
      const m = await sucia(id);
      const atras = {
        ...(await pendiente(rosa.llamar, id)),
        estado: 'sucia',
        sobre: m.operacionId,
      };
      const [a, b] = await Promise.all([
        esperar(i % 3).then(() => enviar(rosa.llamar, id, m)),
        esperar(i % 2).then(() => enviar(rosa.llamar, id, atras)),
      ]);
      espera(a, 204);
      espera(b, 204);
      cuadran(await cambiosDe(id), (await enBase(id))!.estado as Estado);
    }
  });
});

describe('marca contra lo demás', () => {
  it('check-out: gane quien gane, queda sucia', async () => {
    for (let i = 0; i < 10; i += 1) {
      const { id, habitacionId } = await salen.pagada(alguien());
      const m = await sucia(habitacionId);
      const [s, r] = await Promise.all([
        esperar(i % 4).then(() => salir(alguien(), id)),
        esperar(i % 5).then(() => enviar(rosa.llamar, habitacionId, m)),
      ]);
      expect(s.estado, s.texto).toBe(200);
      okO(r, CAMBIO);
      await quedo(habitacionId, 'sucia');
      niega(await enviar(rosa.llamar, habitacionId, m), CAMBIO);
    }
  });

  it('cambio de habitación: la que deja queda sucia', async () => {
    for (let i = 0; i < 6; i += 1) {
      const { id, a } = await h.adentro(alguien());
      const m = await sucia(a);
      const [s, r] = await Promise.all([
        esperar(i % 3).then(() => pasar(alguien(), id, h.libre())),
        esperar(i % 4).then(() => enviar(rosa.llamar, a, m)),
      ]);
      expect(s.estado, s.texto).toBe(200);
      okO(r, CAMBIO);
      await quedo(a, 'sucia');
    }
  });

  it('inspección y fuera de servicio: la marca nunca las pisa', async () => {
    for (let i = 0; i < 8; i += 1) {
      const id = h.libre();
      const m = await sucia(id);
      const destino = i % 2 ? 'inspeccionada' : 'fuera-de-servicio';
      const [r, j] = await Promise.all([
        esperar(i % 3).then(() => enviar(rosa.llamar, id, m)),
        esperar(i % 4).then(() => marcar(llaves.llamar, id, destino)),
      ]);
      okO(r, CAMBIO);
      if (j.estado === 204) await quedo(id, destino);
      else await quedo(id, 'limpia');
      cuadran(await cambiosDe(id), (await enBase(id))!.estado as Estado);
    }
  });

  it('reparto: o alcanzó a marcarla quien la tenía o ya no es suya', async () => {
    for (let i = 0; i < 8; i += 1) {
      const id = h.libre();
      const m = await sucia(id);
      const [r, p] = await Promise.all([
        esperar(i % 3).then(() => enviar(rosa.llamar, id, m)),
        repartir(llaves.llamar, [cambio(id, luz.miembroId, rosa.miembroId)]),
      ]);
      // La recién marcada limpia no se reparte: ahí gana la marca.
      expect([204, 409], p.texto).toContain(p.estado);
      okO(r, NO_ESTA);
      await quedo(id, r.estado === 204 ? 'limpia' : 'sucia');
      if (p.estado !== 204) continue;
      // La misma se reconoce si se aplicó; una nueva ya no le toca.
      if (r.estado !== 204) niega(await enviar(rosa.llamar, id, m), NO_ESTA);
      niega(await enviar(rosa.llamar, id, guardada(m.sobre)), NO_ESTA);
    }
  });
});

it('ni un bloqueo cruzado ni un 500 en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(/deadlock|40P01|55P03|"level":(50|60)|"estado":500/);
});
