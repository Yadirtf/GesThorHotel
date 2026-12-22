import { afterAll, beforeAll, beforeEach, describe, expect, inject, it } from 'vitest';
import {
  con,
  deDispositivo,
  DISPOSITIVOS,
  entrarCon,
  FUGA_DISPOSITIVOS,
  limpiarDispositivos,
  marcado,
  marcar,
  nombreNuevo,
  renovar,
  type Sesion,
  sidDe,
  vigentesDe,
  yo,
} from './apoyo-dispositivos';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import { restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Dispositivos compartidos (#203) en paralelo: tope, nombres, reemplazo y quitar mientras alguien entra. */
const { hotelA } = inject('entorno');
let dueno: Sesion;
let admin: Sesion;

usarIpsDesde(20);
beforeAll(async () => {
  await restaurarHoteles();
  dueno = await entrarCon(hotelA);
  admin = await entrarCon(hotelA.administrador);
});
beforeEach(limpiarDispositivos);
afterAll(limpiarDispositivos);

const quitar = (id: string) => con(dueno.token, 'POST', `${DISPOSITIVOS}/${id}/revocar`);

describe('dispositivos: carreras', () => {
  it('30 a la vez entre dos personas: entran 20 y el resto es tope, nunca 500', async () => {
    const rs = await Promise.all(
      Array.from({ length: 30 }, (_, i) => marcar({ token: (i % 2 ? dueno : admin).token })),
    );
    expect(estados(rs)).toEqual({ 201: 20, 409: 10 });
    const rechazos = rs.filter((r) => r.estado === 409);
    expect(new Set(rechazos.map((r) => r.json?.codigo))).toEqual(new Set(['dispositivo.tope']));
    for (const r of rechazos) expect(r.texto).not.toMatch(FUGA_DISPOSITIVOS);
    expect(await vigentesDe(hotelA.sedeId)).toHaveLength(20);
    // La otra sede tiene su propio tope.
    expect((await marcar({ token: dueno.token, sede: hotelA.sedeSinRol })).estado).toBe(201);
  });

  it('el mismo nombre a la vez, con mayúsculas y espacios: queda uno', async () => {
    const nombre = nombreNuevo();
    const variantes = [nombre, nombre.toUpperCase(), ` ${nombre} `, nombre.replace(' ', '\u00a0 ')];
    const rs = await Promise.all(
      [...variantes, ...variantes].map((n) =>
        marcar({ token: dueno.token, cuerpo: { nombre: n } }),
      ),
    );
    // Con la misma sesión, repetir el nombre es reintentar: reemplaza, nunca duplica.
    expect(rs.every((r) => r.estado === 201 || r.estado === 409)).toBe(true);
    expect(await vigentesDe(hotelA.sedeId)).toHaveLength(1);
  });

  it('con el tope lleno, reemplazar el mismo navegador a la vez no pasa de 20', async () => {
    const mio = await marcado(dueno.token);
    await consultar(
      `INSERT INTO plataforma.dispositivos (empresa_id, sede_id, nombre, hash_token, vence_en)
       SELECT $1, $2, 'Relleno ' || g, sha256(gen_random_uuid()::text::bytea), now() + interval '1 day'
         FROM generate_series(1, 19) g`,
      [hotelA.empresaId, hotelA.sedeId],
    );
    const cookie = deDispositivo(mio.cookie);
    const rs = await Promise.all(
      Array.from({ length: 6 }, () => marcar({ token: dueno.token, cookie })),
    );
    expect(estados(rs)).toEqual({ 201: 1, 409: 5 });
    expect(await vigentesDe(hotelA.sedeId)).toHaveLength(20);
    expect((await yo(dueno.token)).estado).toBe(200);
  });

  it('el mismo navegador marcado a la vez en dos sedes: sin 500 ni interbloqueo', async () => {
    const mio = await marcado(dueno.token);
    const cookie = deDispositivo(mio.cookie);
    const rs = await Promise.all(
      [hotelA.sedeId, hotelA.sedeSinRol, hotelA.sedeId, hotelA.sedeSinRol].map((sede) =>
        marcar({ token: dueno.token, sede, cookie }),
      ),
    );
    expect(estados(rs)).toEqual({ 201: 4 });
    const vigentes = await vigentesDe(hotelA.sedeId);
    expect(vigentes.map((d) => d.id)).not.toContain(mio.id);
  });

  it('entrar, usar y renovar mientras se quita: ninguna sesión queda viva y atada a uno quitado', async () => {
    const marca = registroDesde().length;
    for (let vuelta = 0; vuelta < 4; vuelta += 1) {
      const d = await marcado(admin.token);
      const cookie = deDispositivo(d.cookie);
      const abierta = await entrarCon(hotelA.recepcion, cookie);
      const [nuevas, otras] = await Promise.all([
        Promise.all(Array.from({ length: 4 }, () => entrarCon(hotelA.recepcion, cookie))),
        Promise.all([
          quitar(d.id),
          yo(abierta.token),
          renovar(abierta.refresh),
          quitar(d.id),
          yo(abierta.token),
        ]),
      ]);
      expect(otras.every((r) => r.estado < 500)).toBe(true);
      expect((await yo(abierta.token)).estado).toBe(401);
      const colgadas = await consultar(
        `SELECT s.id FROM plataforma.sesiones s JOIN plataforma.dispositivos d ON d.id = s.dispositivo_id
          WHERE d.revocado_en IS NOT NULL AND s.revocada_en IS NULL AND s.id = ANY($1)`,
        [nuevas.map((s) => sidDe(s.token))],
      );
      expect(colgadas).toEqual([]);
      admin = await entrarCon(hotelA.administrador);
    }
    expect(registroDesde(marca)).not.toMatch(/deadlock|40P01/);
  });
});
