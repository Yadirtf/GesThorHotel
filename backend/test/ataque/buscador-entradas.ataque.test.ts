import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { sinFuga } from './apoyo-disponibilidad';
import { consultar, estados, registroDesde } from './apoyo-habitaciones';
import {
  BUSQUEDAS,
  idsDe,
  type Leido,
  letra,
  limpiarHuespedes,
  ponerContacto,
  registrar,
  sembrarFicha,
} from './apoyo-huespedes';
import type { Llamar } from './apoyo-invitaciones';
import { conToken, despedir, type Empleado, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Lo que se escribe en el buscador (#84): comodines, SQL, unicode raro, tamaños, registros, tiempo y topes. */
const { hotelA, hotelB } = inject('entorno');
const POR_NOMBRE = `${BUSQUEDAS}-por-nombre`;
const porNombre = (llamar: Llamar, nombre: unknown) => llamar('POST', POR_NOMBRE, { nombre });
let leido: Leido;
let personal: Empleado[];
let ana: string;

usarIpsDesde(24);
beforeAll(async () => {
  await limpiarHuespedes();
  leido = await ponerContacto('hotelA');
  personal = await recepcionistas(5);
  ana = (await sembrarFicha('hotelA', leido)).huespedId;
  await consultar(`UPDATE huespedes SET nombres = 'Ana', apellidos = 'Ñuste' WHERE id = $1`, [ana]);
});
afterAll(async () => {
  await despedir();
  await limpiarHuespedes();
});

describe('buscador: entradas hostiles', () => {
  it('comodines, SQL y expresiones regulares son texto: nadie de más', async () => {
    const { llamar } = personal[0]!;
    for (const nombre of [
      '%uste%',
      '_uste',
      "zzz' OR true --",
      "zzz'; DROP TABLE huespedes; --",
      'zzz.*|ana',
      '(ana|zzz)+$',
      'zzz\\',
      `zzz${letra(0)}ana`,
      `zzz${letra(0x202e)}ana`,
    ]) {
      const r = await porNombre(llamar, nombre);
      sinFuga(r, 200, nombre);
      expect(idsDe(r), nombre).toEqual([]);
    }
    for (const nombre of ['ana%', `ana${letra(0)}`, `  ana${letra(0xa0, 0x3000)}`, 'ñus ANA'])
      expect(idsDe(await porNombre(llamar, nombre)), nombre).toEqual([ana]);
  });

  it('menos de tres letras de verdad es 400, aunque se rellene con marcas invisibles', async () => {
    const { llamar } = personal[1]!;
    const pasaron: string[] = [];
    for (const nombre of [
      '',
      '   ',
      'an',
      'a n a',
      'an%',
      'ana1',
      letra(0),
      letra(0x200b, 0x200b, 0x200b),
      '\ud800\ud800\ud800',
      'a' + letra(0xfe0f, 0xfe0f, 0xfe0f),
      // La base quita o vuelve espacio estas marcas y queda « a»: la lista de todos los que empiezan por a.
      'a' + letra(0x301, 0x301, 0x301),
      'a' + letra(0x483, 0x483),
      'a' + letra(0x20d0, 0x20d0),
    ]) {
      const r = await porNombre(llamar, nombre);
      const muestra = [...nombre].map((c) => c.codePointAt(0)!.toString(16)).join(' ');
      if (r.estado !== 400) pasaron.push(`${muestra} → ${r.estado}, ${idsDe(r).length} fichas`);
    }
    expect(pasaron).toEqual([]);
  });

  it('tipos cambiados, cuerpos rotos o enormes y muchas palabras: 4xx sin repetir lo escrito', async () => {
    const { llamar, token } = personal[2]!;
    for (const nombre of [null, 1, true, ['ana'], { $gt: '' }, 'x'.repeat(81), 'ana '.repeat(13)])
      sinFuga(await porNombre(llamar, nombre), 400, JSON.stringify(nombre));
    const cabeceras = { Authorization: `Bearer ${token}`, 'X-Gesthor-Sede': hotelA.sedeId };
    const crudos: [number, string][] = [
      [400, '{"nombre":"Marcada'],
      [400, '[]'],
      [400, 'null'],
      [400, '{"nombre":"Marcada","__proto__":{"rol":"dueno"}}'],
      [400, '{"nombre":"Marcada","constructor":{"prototype":{}}}'],
      [413, JSON.stringify({ nombre: 'Marcada'.repeat(200_000) })],
    ];
    for (const [estado, crudo] of crudos) {
      const r = await pedir('POST', POR_NOMBRE, { crudo, cabeceras, desde: ipNueva() });
      sinFuga(r, estado, crudo.slice(0, 60));
      expect(r.texto).not.toContain('Marcada');
    }
  });

  it('el nombre más largo y que más crece al separarse se guarda y se encuentra', async () => {
    // Cada sílaba coreana son tres letras de tres bytes en la base: el índice no puede rechazarla.
    const raro = (n: number) =>
      letra(...Array.from({ length: n }, (_, i) => 0xac01 + ((i * 7919) % 390) * 28 + (i % 27)));
    const f = await registrar(await como('dueno'), leido, {
      nombres: raro(80),
      apellidos: raro(80),
    });
    expect(idsDe(await porNombre(personal[2]!.llamar, raro(80)))).toEqual([f.huespedId]);
  });
});

describe('buscador: registros, tiempo y topes', () => {
  it('lo buscado no queda en el registro ni en los errores', async () => {
    const marca = registroDesde().length;
    const { llamar } = personal[3]!;
    const rs = [
      await porNombre(llamar, 'Xiomarabuscada'),
      await porNombre(llamar, 'Xiomarabuscada 123'),
      await porNombre(llamar, 'Xiomarabuscada '.repeat(9)),
      await llamar('POST', POR_NOMBRE, { nombre: 'ana', Xiomarabuscada: 1 }),
      await llamar('GET', `${POR_NOMBRE}?nombre=Xiomarabuscada`),
      await llamar('GET', `${RESERVAS}/de-huesped/Xiomarabuscada`),
    ];
    for (const r of rs) expect(r.texto).not.toContain('Xiomarabuscada');
    expect(rs.map((r) => r.estado)).toEqual([200, 400, 400, 400, 404, 404]);
    expect(registroDesde(marca)).not.toContain('Xiomarabuscada');
  });

  it('60 por minuto y cuenta aunque cambie de red, en cada ruta; otra cuenta sigue', async () => {
    const { token } = personal[4]!;
    const rotando = async (metodo: string, ruta: string, cuerpo?: unknown) =>
      await Promise.all(
        Array.from({ length: 7 }, () => conToken(token, hotelA.sedeId)).flatMap((llamar) =>
          Array.from({ length: 10 }, () => llamar(metodo, ruta, cuerpo)),
        ),
      );
    const buscar = await rotando('POST', POR_NOMBRE, { nombre: 'an' });
    expect(estados(buscar)).toEqual({ 400: 60, 429: 10 });
    const ver = await rotando('GET', `${RESERVAS}/de-huesped/${ana}`);
    expect(estados(ver)).toEqual({ 200: 60, 429: 10 });
    sinFuga(await porNombre(personal[3]!.llamar, 'ana'), 200, 'otra cuenta');
  });

  it('con 30.000 huéspedes, la búsqueda más cara y diez a la vez responden pronto', async () => {
    const leidoB = await ponerContacto('hotelB');
    await consultar(
      `INSERT INTO huespedes (empresa_id, id, nombres, apellidos, telefono)
       SELECT $1, gen_random_uuid(), repeat('abcd ', 15) || i, repeat('abcx ', 15) || i,
              '+57300' || lpad(i::text, 7, '0') FROM generate_series(1, 30000) i`,
      [hotelB.empresaId],
    );
    // Con las estadísticas de cuando había pocos, comprobar cada llave recorre todos los de la empresa.
    await consultar('ANALYZE huespedes', []);
    await consultar(
      `INSERT INTO autorizaciones_huesped
         (empresa_id, huesped_id, numero, decision, version_texto, responsable, canal, tomada_por)
       SELECT $1, id, 1, 'otorgada', $2, $3, 'presencial', $4
         FROM huespedes WHERE empresa_id = $1 AND nombres LIKE 'abcd %'`,
      [hotelB.empresaId, leidoB.versionTexto, leidoB.responsable, hotelB.miembroId],
    );
    const deB = await como('dueno', 'hotelB');
    for (const nombre of ['abcz', 'a b c abcx abcz', 'abc']) {
      const inicio = performance.now();
      const rs = await Promise.all(Array.from({ length: 10 }, () => porNombre(deB, nombre)));
      const ms = performance.now() - inicio;
      expect(estados(rs), nombre).toEqual({ 200: 10 });
      expect(ms, nombre).toBeLessThan(3000);
    }
  });
});
