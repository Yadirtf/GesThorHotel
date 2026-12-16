import { exito, fallo } from '@gesthor/dominio';
import { describe, expect, it } from 'vitest';
import { AceptarInvitacion } from '../../../src/modulos/identidad/aplicacion/aceptar-invitacion';
import { erroresSesion } from '../../../src/modulos/identidad/aplicacion/errores-sesion';
import type {
  CuentaQueAcepta,
  InvitacionesPublicas,
  ResultadoAceptacion,
} from '../../../src/modulos/identidad/aplicacion/puertos/invitaciones-publicas';

const TOKEN = 'a'.repeat(43);
const VISTA = {
  empresa: 'Hotel Las Brisas',
  nombre: 'Ana',
  usuario: 'ana.lasbrisas',
  venceEn: new Date('2026-12-19T12:00:00Z'),
  roles: [{ sede: 'Las Brisas', rol: 'recepcion' }],
};

function armar(
  resultado: ResultadoAceptacion = { resultado: 'aceptada', usuario: 'ana.lasbrisas' },
) {
  const llamadas = { ver: 0, hash: 0, aceptadas: [] as CuentaQueAcepta[] };
  const invitaciones: InvitacionesPublicas = {
    ver: (t) => {
      llamadas.ver += 1;
      return Promise.resolve(t === TOKEN ? VISTA : null);
    },
    aceptar: (_t, cuenta) => {
      llamadas.aceptadas.push(cuenta);
      return Promise.resolve(resultado);
    },
  };
  const hasheador = {
    hashear: (c: string) => {
      llamadas.hash += 1;
      return Promise.resolve(`h:${c}`);
    },
  };
  const verificar = {
    ejecutar: (i: { contrasena: string }) =>
      Promise.resolve(
        i.contrasena === 'la buena de siempre'
          ? exito({ cuentaId: 'cuenta-existente', hash: 'x', estado: 'activa' as const })
          : fallo(erroresSesion.credencialesInvalidas()),
      ),
  };
  return {
    casos: new AceptarInvitacion(invitaciones, hasheador, verificar, () => 'cuenta-nueva'),
    llamadas,
  };
}
const codigo = (r: { ok: boolean; error?: { codigo: string } }) => (r.ok ? 'ok' : r.error?.codigo);
const nueva = (cambios = {}) => ({
  token: TOKEN,
  tipo: 'nueva' as const,
  nombre: 'Ana',
  contrasena: 'una frase segura',
  ...cambios,
});
const existente = (contrasena: string) => ({
  token: TOKEN,
  tipo: 'existente' as const,
  identificador: 'ana@hotel.co',
  contrasena,
  ip: '203.0.113.1',
  ipCliente: '203.0.113.1',
  verificacionHumana: null,
});

describe('AceptarInvitacion', () => {
  it('un enlace con forma imposible ni se consulta; uno que no sirve da el mismo error', async () => {
    const { casos, llamadas } = armar();
    expect(codigo(await casos.consultar('corto'))).toBe('invitacion.invalida');
    expect(llamadas.ver).toBe(0);
    expect(codigo(await casos.consultar('b'.repeat(43)))).toBe('invitacion.invalida');
    expect(codigo(await casos.consultar(TOKEN))).toBe('ok');
  });

  it('cuenta nueva: valida nombre y contraseña, calcula el hash y entra con su usuario', async () => {
    const { casos, llamadas } = armar();
    expect(codigo(await casos.aceptar(nueva({ contrasena: 'corta' })))).toBe('contrasena.corta');
    expect(codigo(await casos.aceptar(nueva({ nombre: ' ' })))).toBe('nombre.invalido');
    expect(llamadas.hash).toBe(0);
    const r = await casos.aceptar(nueva());
    expect(r).toEqual({ ok: true, valor: { usuario: 'ana.lasbrisas' } });
    expect(llamadas.aceptadas).toEqual([
      { tipo: 'nueva', cuentaId: 'cuenta-nueva', nombre: 'Ana', hash: 'h:una frase segura' },
    ]);
  });

  it('un enlace que no sirve no gasta Argon2', async () => {
    const { casos, llamadas } = armar();
    expect(codigo(await casos.aceptar(nueva({ token: 'b'.repeat(43) })))).toBe(
      'invitacion.invalida',
    );
    expect(llamadas.hash).toBe(0);
  });

  it('cuenta existente: solo con su contraseña; nunca se cuelga una cuenta ajena', async () => {
    const { casos, llamadas } = armar();
    expect(codigo(await casos.aceptar(existente('otra cualquiera')))).toBe(
      'sesion.credenciales_invalidas',
    );
    expect(llamadas.aceptadas).toEqual([]);
    expect(codigo(await casos.aceptar(existente('la buena de siempre')))).toBe('ok');
    expect(llamadas.aceptadas).toEqual([{ tipo: 'existente', cuentaId: 'cuenta-existente' }]);
  });

  it('ya miembro, suspendida o enlace quemado en la carrera: errores claros', async () => {
    expect(codigo(await armar({ resultado: 'ya_miembro' }).casos.aceptar(nueva()))).toBe(
      'invitacion.ya_miembro',
    );
    expect(codigo(await armar({ resultado: 'suspendida' }).casos.aceptar(nueva()))).toBe(
      'sesion.sin_acceso',
    );
    expect(codigo(await armar({ resultado: 'invalida' }).casos.aceptar(nueva()))).toBe(
      'invitacion.invalida',
    );
  });
});
