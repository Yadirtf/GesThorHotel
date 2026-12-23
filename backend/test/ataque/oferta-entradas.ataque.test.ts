import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import type { Sesion } from './apoyo-dispositivos';
import { consultar, limpio, registroDesde } from './apoyo-habitaciones';
import {
  dejarBorrador,
  FUGA_OFERTA,
  fotoOfertas,
  guardar,
  operador,
  plan,
  quitarOperadores,
  revisionActual,
} from './apoyo-oferta';
import { type Respuesta, usarIpsDesde } from './cliente';

/** Entradas hostiles de la propia operadora (#219): 400 limpio, nada guardado y nunca un 500. */
const { hotelA, hotelB } = inject('entorno');
let sesiones: Sesion[];
let turno = 0;
let marca: number;
let revision: number;
let antes: object[];
const REPARTO = [0, 1, 0, 2];
/** Entre varias operadoras: cada una guarda hasta 60 veces por minuto. */
const token = (): string => sesiones[REPARTO[(turno += 1) % REPARTO.length]!]!.token;

usarIpsDesde(100);
beforeAll(async () => {
  marca = registroDesde().length;
  await quitarOperadores();
  sesiones = [];
  for (const persona of [hotelA, hotelA.administrador, hotelB])
    sesiones.push(await operador(persona));
  revision = await dejarBorrador(token());
  antes = await fotoOfertas();
});
afterAll(quitarOperadores);

const oferta = (planes: unknown, sueltos: unknown = []) => ({ revision, planes, sueltos });
async function malo(cuerpo: unknown, muestra: string): Promise<Respuesta> {
  const r = await guardar(token(), cuerpo);
  limpio(r, 400, muestra);
  expect(r.texto, muestra).not.toMatch(FUGA_OFERTA);
  return r;
}

describe('precios', () => {
  const PRECIOS: unknown[] = [
    '6000.50',
    '6000.001',
    '6000,01',
    '6.000',
    '6.000.000',
    '6e3',
    '6E+3',
    '1e999',
    '0x1770',
    '-6000',
    '--6000',
    '+-6000',
    '0',
    '-0',
    '',
    ' ',
    '999',
    '100001',
    '9999999999999999',
    '99999999999999999999',
    'NaN',
    'Infinity',
    '６０００',
    '٦٠٠٠',
    '6000\u0000',
    '6\u200b000',
    '\u202e0006',
    "6000'; DROP TABLE x",
    6000,
    6000.5,
    null,
    true,
    ['6000'],
    { valor: '6000' },
  ];

  it('por habitación: raros, con centavos, exponenciales, negativos, enormes o de otro tipo', async () => {
    for (const precioHabitacion of PRECIOS)
      await malo(oferta([plan({ precioHabitacion })]), JSON.stringify(precioHabitacion));
    expect(await fotoOfertas()).toEqual(antes);
  });

  it('mínimo y módulo suelto: fuera de rango, menor que una habitación o como número', async () => {
    for (const precio of ['5000001', '999', '1e6', '-39000', '39000.01', 39000, null]) {
      await malo(oferta([plan({ minimoSede: precio })]), `mínimo ${precio}`);
      await malo(oferta([plan()], [{ modulo: 'motor-reservas', precio }]), `suelto ${precio}`);
    }
    await malo(oferta([plan({ precioHabitacion: '6000', minimoSede: '5999' })]), 'mínimo menor');
    expect(await fotoOfertas()).toEqual(antes);
  });
});

describe('textos, ids y listas', () => {
  it('nombre y frase con NUL, bidi, ancho cero, sustitutos sueltos, zalgo, vacíos o largos', async () => {
    for (const texto of [
      'Pl\u0000an',
      'Plan\u202eoirartnoc',
      'Pl\u2066an',
      'Pl\u200ban',
      '\ud800Plan',
      'Pl\u0007an',
      'Pla\u2800n',
      'a\u0301\u0301\u0301\u0301\u0301b',
      '\u3164\u3164\u3164',
      '   ',
      'x',
      '🏨🏨',
      'x'.repeat(91),
      '\ufdfa'.repeat(90) + 'xx',
      7,
      null,
      ['Plan'],
    ]) {
      const muestra = JSON.stringify(texto).slice(0, 40);
      const r = await malo(oferta([plan({ nombre: texto, frase: texto })]), muestra);
      expect(Object.keys(r.json?.campos ?? {}), muestra).toEqual([
        'planes.0.nombre',
        'planes.0.frase',
      ]);
    }
    expect(await fotoOfertas()).toEqual(antes);
  });

  it('un salto de línea o un espacio de más no se guarda: queda el texto y el precio limpios', async () => {
    const actual = await revisionActual();
    const planes = [plan({ nombre: ' Pla\u2028n\n', precioHabitacion: '6000\n' })];
    expect((await guardar(token(), { revision: actual, planes, sueltos: [] })).estado).toBe(200);
    const [fila] = await consultar<object>(
      'SELECT nombre, precio_habitacion::text AS precio FROM plataforma.oferta_planes WHERE numero = 0',
      [],
    );
    expect(fila).toEqual({ nombre: 'Pla n', precio: '6000.00' });
    revision = actual + 1;
    antes = await fotoOfertas();
  });

  it('ids repetidos (también en mayúsculas), nombres iguales sin tildes y dos recomendados', async () => {
    const planId = randomUUID();
    await malo(oferta([plan({ planId }), plan({ planId })]), 'id repetido');
    await malo(oferta([plan({ planId }), plan({ planId: planId.toUpperCase() })]), 'mayúsculas');
    await malo(oferta([plan({ nombre: 'Básico' }), plan({ nombre: ' BASICO ' })]), 'nombre');
    await malo(oferta([plan({ recomendado: true }), plan({ recomendado: true })]), 'recomendados');
    for (const id of ['', '0', `${planId}'--`, `{${planId}}`, `${planId}\n`, 1, null, [planId]])
      await malo(oferta([plan({ planId: id })]), `id ${JSON.stringify(id)}`);
  });

  it('módulos del prototipo, el núcleo, repetidos, sin su dependencia, desconocidos o listas que no lo son', async () => {
    for (const modulos of [
      ['__proto__'],
      ['constructor'],
      ['toString'],
      ['nucleo'],
      ['motor-reservas', 'motor-reservas'],
      ['pos-inventario'],
      ['no-existe'],
      ["x'); --"],
      [null],
      [['motor-reservas']],
      {},
      'motor-reservas',
      null,
    ]) {
      await malo(oferta([plan({ modulos })]), `plan ${JSON.stringify(modulos)}`);
    }
    for (const modulo of ['__proto__', 'hasOwnProperty', 'nucleo', '', null, {}])
      await malo(
        oferta([plan()], [{ modulo, precio: '39000' }]),
        `suelto ${JSON.stringify(modulo)}`,
      );
    const dos = { modulo: 'motor-reservas', precio: '39000' };
    await malo(oferta([plan()], [dos, dos]), 'suelto repetido');
    expect(await fotoOfertas()).toEqual(antes);
  });
});

it('nada de esto dejó un error interno en el registro', () => {
  expect(registroDesde(marca)).not.toMatch(FUGA_OFERTA);
});
