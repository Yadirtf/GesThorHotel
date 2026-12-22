import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { FUGA, registroDesde } from './apoyo-habitaciones';
import { codigo } from './apoyo-invitaciones';
import {
  DEFECTO,
  distinta,
  fotoPoliticas,
  FUGA_POLITICAS,
  politica,
  POLITICAS,
  sinFuga,
} from './apoyo-politicas';
import { como, restaurarHoteles, tokenDe } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** Cuerpos hostiles al guardar las políticas (#70): 4xx limpio, nada escrito y nunca un 500. */
const { hotelA, hotelB } = inject('entorno');
const letra = (...puntos: number[]) => String.fromCodePoint(...puntos);
const marca = registroDesde().length;

usarIpsDesde(28);
beforeAll(async () => {
  await restaurarHoteles();
  const r = await (await como('administrador'))('PUT', POLITICAS, distinta(5));
  sinFuga(r, 200, 'siembra');
});
afterAll(restaurarHoteles);

/** Todas dan 400 y la base queda igual; en tandas y cambiando de IP para no chocar con el limitador. */
async function rechazados(cuerpos: readonly unknown[], esperado: string): Promise<void> {
  const antes = await fotoPoliticas();
  for (let i = 0; i < cuerpos.length; i += 10) {
    const llamar = await como('administrador');
    const tanda = cuerpos.slice(i, i + 10);
    const rs = await Promise.all(tanda.map((c) => llamar('PUT', POLITICAS, c)));
    rs.forEach((r, j) => {
      const muestra = JSON.stringify(tanda[j]).slice(0, 220);
      sinFuga(r, 400, muestra);
      expect(codigo(r), muestra).toBe(esperado);
      expect(r.texto.length, muestra).toBeLessThan(2_000);
      expect(r.texto, muestra).not.toMatch(/DROP|script/);
    });
  }
  expect(await fotoPoliticas()).toEqual(antes);
}
const con = (campo: string, valores: readonly unknown[]) =>
  valores.map((v) => politica({ version: 1, [campo]: v }));
const RAROS = [null, '', ' ', 'null', 'NaN', [], {}, [[]], { $gt: 0 }, 1e308, 'a'.repeat(50_000)];

describe('políticas: valores raros', () => {
  it('horas que no son en punto, fuera del día, con SQL, unicode o de otro tipo: 400', async () => {
    const horas = [
      ...RAROS,
      ...['24:00', '25:00', '-1:00', '3:00', '15:30', '15:00:00', '15:00:01', '15', '1500'],
      ...['15:00\n', '\n15:00', '15:00 ', '15:00\r\n', '15:00+05', '15:00 PM', 'allballs', 'now'],
      ...["15:00'", "15:00'; DROP TABLE politicas_sede;--", '<script>', '$1', '%00', '__proto__'],
      ...[`15:00${letra(0)}`, `${letra(0xff11, 0xff15)}:00`, `15${letra(0xff1a)}00`],
      ...[`${letra(0x661, 0x665)}:00`, `${letra(0x202e)}15:00`, `15:0${letra(0xd800)}`],
      ...[15, true, ['15:00'], { toString: '15:00' }],
    ];
    await rechazados(
      [...con('horaEntrada', horas), ...con('horaSalida', horas)],
      'solicitud.invalida',
    );
  });

  it('plazos, sí o no y versiones de otro tipo o fuera de lista: 400', async () => {
    const dias = [2, -1, 4, 8, 365, 0.5, 1.0000001, '0', '1', true, false, [1], 'x', 2 ** 53];
    const versiones = [-1, 1.5, '1', true, [1], 2 ** 31 - 1, 2 ** 31, 2 ** 53, -(2 ** 31)];
    const siNo = [0, 1, 'true', 'false', 'on', [true], 'sí'];
    await rechazados(
      [
        ...con('diasCancelacionGratis', [...RAROS.filter((v) => v !== null), ...dias]),
        ...con('version', [...RAROS, ...versiones]),
        ...con('recibeNinos', [...RAROS, ...siNo]),
        ...con('recibeMascotas', [...RAROS, ...siNo]),
      ],
      'solicitud.invalida',
    );
  });

  it('campos ausentes o de más (empresa, sede, número, quién, constructor): 400', async () => {
    const ausentes = Object.keys(DEFECTO).map((campo) =>
      politica({ version: 1, [campo]: undefined }),
    );
    const extras = [
      { sedeId: hotelA.sedeSinRol },
      { sede_id: hotelA.sedeSinRol },
      { empresaId: hotelB.empresaId },
      { empresa_id: hotelB.empresaId },
      ...[{ numero: 9 }, { rol: 'dueno' }, { estado: 'x' }, { porcentaje: 100 }, { '': 1 }],
      ...[{ constructor: { prototype: { version: 1 } } }, { toString: 1 }, { hasOwnProperty: 1 }],
      ...[{ HoraEntrada: '15:00' }, { [`version${letra(0)}`]: 1 }, { ['x'.repeat(500)]: 1 }],
    ].map((extra) => politica({ version: 1, ...extra }));
    await rechazados([...ausentes, ...extras], 'solicitud.invalida');
  });

  it('salir después de entrar: 400 con el campo; iguales o de medianoche sí valen', async () => {
    const horas = (horaEntrada: string, horaSalida: string, version = 1) =>
      politica({ horaEntrada, horaSalida, version });
    await rechazados(
      [horas('12:00', '13:00'), horas('00:00', '23:00'), horas('09:00', '10:00', 99)],
      'politicas.horas_invalidas',
    );
    const llamar = await como('administrador');
    for (const [i, cuerpo] of [horas('00:00', '00:00'), horas('23:00', '23:00', 2)].entries()) {
      const r = await llamar('PUT', POLITICAS, cuerpo);
      sinFuga(r, 200, 'límite');
      expect(r.json).toEqual({ ...cuerpo, version: i + 2 });
    }
  });
});

describe('políticas: cuerpo crudo', () => {
  it('__proto__, JSON roto, otro tipo de contenido y 2 MB: 4xx sin cambiar nada', async () => {
    const antes = await fotoPoliticas();
    const base = {
      Authorization: `Bearer ${await tokenDe('administrador')}`,
      'X-Gesthor-Sede': hotelA.sedeId,
    };
    const bueno = JSON.stringify(distinta(9, 3));
    const sin = `{"version":3,"horaEntrada":"15:00","horaSalida":"12:00","recibeNinos":true`;
    const casos: [string, number, string?][] = [
      [`{"__proto__":{"recibeMascotas":true},${bueno.slice(1)}`, 400],
      // Los campos que faltan no se toman del prototipo.
      [`${sin},"__proto__":{"recibeMascotas":true,"diasCancelacionGratis":1}}`, 400],
      [`{"__proto__":${bueno}}`, 400],
      [`{"constructor":{"prototype":${bueno}}}`, 400],
      ...['{"version":', '[]', `[${bueno}]`, 'null', '1', '""', '', '{}', `${bueno}}`].map(
        (crudo): [string, number] => [crudo, 400],
      ),
      [bueno, 400, 'text/plain'],
      ['version=3&horaEntrada=15:00', 400, 'application/x-www-form-urlencoded'],
      ['['.repeat(50_000), 400],
      [`{"x":"${'x'.repeat(2_000_000)}"}`, 413],
    ];
    for (const [crudo, estado, tipo] of casos) {
      const cabeceras = { ...base, ...(tipo ? { 'Content-Type': tipo } : {}) };
      const r = await pedir('PUT', POLITICAS, { crudo, cabeceras, desde: ipNueva() });
      sinFuga(r, estado, crudo.slice(0, 100));
      expect(r.texto.length).toBeLessThan(2_000);
    }
    expect(await fotoPoliticas()).toEqual(antes);
    // El prototipo sigue limpio: una sede sin guardar responde las de por defecto, sin nada de más.
    const otra = await (await como('dueno', 'hotelB'))('GET', POLITICAS);
    expect(otra.json).toEqual(DEFECTO);
  });

  it('el registro no guarda SQL, restricciones ni lo que mandó el atacante', () => {
    const registro = registroDesde(marca);
    expect(registro).not.toMatch(FUGA);
    expect(registro).not.toMatch(FUGA_POLITICAS);
    expect(registro).not.toMatch(/DROP TABLE|"level":(50|60)/);
  });
});
