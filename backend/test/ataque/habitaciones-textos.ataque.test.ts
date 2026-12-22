import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { conectarBasePrueba } from '../integracion/base-datos-prueba';
import {
  FUGA,
  HABITACIONES,
  limpio,
  lote,
  PISOS,
  registroDesde,
  type Sembrado,
  sembrar,
  tipo,
  TIPOS,
} from './apoyo-habitaciones';
import { codigo, type Llamar } from './apoyo-invitaciones';
import { como, restaurarHoteles } from './apoyo-sedes';
import { usarIpsDesde } from './cliente';

/** Textos que la API y la base pueden medir o comparar distinto, y qué se ve cuando la base sí falla (#65). */
let llamar: Llamar;
let mio: Sembrado;

usarIpsDesde(195);
beforeAll(async () => {
  await restaurarHoteles();
  llamar = await como('administrador');
  mio = await sembrar(llamar);
});
afterAll(restaurarHoteles);

const elTipo = () => `${TIPOS}/${mio.tipoId}`;
const elPiso = () => `${PISOS}/${mio.pisoId}`;

describe('inventario: la API y la base ven el mismo texto', () => {
  it('el mismo número escrito distinto choca: mayúsculas, espacios y tildes descompuestas', async () => {
    const l = lote(mio.tipoId, ['cabaña  a1']);
    limpio(await llamar('POST', HABITACIONES, l), 201, 'primera');
    for (const n of ['CABAÑA A1', ' Cabaña a1 ', 'cabaña a1'.normalize('NFD')]) {
      const r = await llamar('POST', HABITACIONES, lote(mio.tipoId, [n]));
      expect([r.estado, codigo(r)], n).toEqual([409, 'habitacion.numero_repetido']);
    }
    const mismo = await llamar('POST', HABITACIONES, lote(mio.tipoId, ['z1', 'Z1']));
    expect([mismo.estado, codigo(mismo)]).toEqual([409, 'habitacion.numero_repetido']);
  });

  it('nombres que JavaScript y la base pasan a minúsculas distinto: 409, nunca 500', async () => {
    const pares = [
      ['ΟΔΟΣ', 'οδοσ'],
      ['İbagué', 'ibagué'],
    ] as const;
    for (const [uno, dos] of pares) {
      limpio(await llamar('POST', TIPOS, tipo({ nombre: uno })), 201, uno);
      limpio(await llamar('POST', TIPOS, tipo({ nombre: dos })), 409, dos);
      limpio(await llamar('PATCH', elTipo(), { nombre: dos }), 409, dos);
      limpio(await llamar('PATCH', elPiso(), { nombre: uno }), 200, uno);
      const piso = { pisoId: randomUUID(), nombre: dos };
      limpio(await llamar('POST', HABITACIONES, lote(mio.tipoId, ['801'], piso)), 409, dos);
    }
  });

  it('en los límites justos y con letras fuera del plano básico la base acepta lo mismo', async () => {
    const letra = String.fromCodePoint(0x1d400);
    for (const nombre of [letra.repeat(60), 'ab', `${'e'.repeat(59)}${'é'.normalize('NFD')}`]) {
      limpio(await llamar('POST', TIPOS, tipo({ nombre })), 201, nombre);
    }
    limpio(await llamar('POST', TIPOS, tipo({ nombre: letra })), 400, 'una letra, dos unidades');
    limpio(await llamar('PATCH', elPiso(), { nombre: letra.repeat(40) }), 200, 'piso 40');
    const sharp = lote(mio.tipoId, ['ß'.repeat(10), 'ñ'.repeat(20)]);
    limpio(await llamar('POST', HABITACIONES, sharp), 201, 'ß crece al pasar a mayúsculas');
    limpio(await llamar('POST', HABITACIONES, lote(mio.tipoId, ['ß'.repeat(11)])), 400, '22');
  });
});

describe('inventario: cuando la base falla de verdad', () => {
  it('una fila retenida hasta el límite de consulta: 5xx sin SQL en la respuesta ni datos en el registro', async () => {
    const marca = registroDesde().length;
    const secreto = `RETENIDA ${inject('entorno').hotelA.sedeId.slice(0, 4).toUpperCase()}`;
    const admin = conectarBasePrueba();
    const cliente = await admin.pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query('SELECT 1 FROM habitaciones WHERE id = $1 FOR UPDATE', [
        mio.habitacionId,
      ]);
      const r = await llamar('PATCH', `${HABITACIONES}/${mio.habitacionId}`, { numero: secreto });
      expect(r.estado, r.texto).toBeGreaterThanOrEqual(500);
      expect(r.texto).not.toMatch(FUGA);
    } finally {
      await cliente.query('ROLLBACK');
      cliente.release();
      await admin.pool.end();
    }
    // La API escribe el registro en otro proceso: puede llegar un instante después que la respuesta.
    await expect.poll(() => registroDesde(marca).length, { timeout: 5_000 }).toBeGreaterThan(0);
    const registro = registroDesde(marca);
    // El registro sí guarda la sentencia con $1 y la pila, a propósito (sanear-mensaje.ts): nunca los valores.
    expect(registro).not.toMatch(/params:/i);
    expect(registro).not.toContain(mio.tipoId);
    expect(registro).not.toContain(secreto);
    limpio(await llamar('GET', HABITACIONES), 200, 'la sede sigue funcionando');
  });
});
