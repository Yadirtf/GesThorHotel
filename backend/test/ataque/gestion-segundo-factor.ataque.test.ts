import { describe, expect, inject, it } from 'vitest';
import {
  administradoraConSesion,
  conToken,
  credencialesApp,
  RUTA_CAMBIO,
  RUTA_CODIGOS,
  RUTA_CONFIRMAR,
  RUTA_ESTADO,
} from './apoyo-gestion-segundo-factor';
import { administradoraInscrita, codigoMalo, SIN_TRAZA } from './apoyo-segundo-factor';
import { entrarComo, pedir } from './cliente';

/** Ataques a gestionar la verificación (#176) con una sesión robada: sin contraseña y código no basta. */
const codigoDe = (r: { json: Record<string, unknown> | null }) => r.json?.codigo;
const QUE_CAMBIAN = [RUTA_CODIGOS, RUTA_CAMBIO];

describe('sin sesión o con un token inválido', () => {
  it('las cuatro rutas responden 401 sin datos', async () => {
    for (const [metodo, ruta] of [
      ['GET', RUTA_ESTADO],
      ['POST', RUTA_CODIGOS],
      ['POST', RUTA_CAMBIO],
      ['POST', RUTA_CONFIRMAR],
    ] as const) {
      const cuerpo = metodo === 'POST' ? {} : undefined;
      expect((await pedir(metodo, ruta, { cuerpo })).estado).toBe(401);
      const falso = await conToken('a.b.c', metodo, ruta, cuerpo);
      expect(falso.estado).toBe(401);
      expect(falso.texto).not.toMatch(SIN_TRAZA);
    }
  });
});

describe('sesión robada sin contraseña o sin código', () => {
  it('nunca 401 (la app cerraría la sesión) sino 403, y no entrega códigos ni secreto', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const otra = await administradoraInscrita();
    const intentos = [
      { contrasena: 'no-es-la-mia', codigo: credencialesApp(cuenta).codigo },
      { contrasena: cuenta.contrasena, codigo: codigoMalo(cuenta.secreto) },
      { contrasena: cuenta.contrasena, codigoRecuperacion: otra.codigosRecuperacion[0] },
      { contrasena: otra.contrasena, codigo: credencialesApp(otra).codigo },
    ];
    for (const [i, cuerpo] of intentos.entries()) {
      const r = await conToken(sesion.token, 'POST', QUE_CAMBIAN[i % 2] ?? RUTA_CODIGOS, cuerpo);
      expect(r.estado, JSON.stringify(cuerpo)).toBe(403);
      expect(codigoDe(r)).toBe('cuenta.reautenticacion_invalida');
      expect(r.json?.codigosRecuperacion).toBeUndefined();
      expect(r.json?.secreto).toBeUndefined();
    }
    // La sesión sigue sirviendo: el 403 no la cerró.
    expect((await conToken(sesion.token, 'GET', RUTA_ESTADO)).estado).toBe(200);
  });

  it('el mensaje no distingue si falló la contraseña o el código', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const malaClave = await conToken(sesion.token, 'POST', RUTA_CODIGOS, {
      ...credencialesApp(cuenta),
      contrasena: 'otra',
    });
    const malCodigo = await conToken(sesion.token, 'POST', RUTA_CODIGOS, {
      contrasena: cuenta.contrasena,
      codigo: codigoMalo(cuenta.secreto, 50),
    });
    expect(malaClave.json).toEqual(malCodigo.json);
  });
});

describe('cuerpos hostiles', () => {
  it('codigo y codigoRecuperacion juntos, campos de más y tipos cambiados: 400 sin traza', async () => {
    const { cuenta, sesion } = await administradoraConSesion();
    const base = credencialesApp(cuenta);
    const malos: unknown[] = [
      { ...base, codigoRecuperacion: cuenta.codigosRecuperacion[0] },
      { contrasena: cuenta.contrasena },
      { ...base, cuentaId: inject('entorno').hotelB.miembroId },
      { ...base, empresaId: inject('entorno').hotelB.empresaId },
      { ...base, sesionId: '00000000-0000-0000-0000-000000000000' },
      { ...base, codigo: 123456 },
      { ...base, contrasena: ['a'] },
      { ...base, contrasena: 'x'.repeat(129) },
      { ...base, codigo: '1'.repeat(21) },
      JSON.parse(`{"contrasena":"x","codigo":"123456","__proto__":{"admin":true}}`),
      { contrasena: "' OR 1=1 --", codigo: "123456'; DROP TABLE plataforma.cuentas; --" },
      null,
      [],
    ];
    for (const cuerpo of malos) {
      for (const ruta of QUE_CAMBIAN) {
        const r = await conToken(sesion.token, 'POST', ruta, cuerpo);
        expect([400, 403], `${ruta} ${JSON.stringify(cuerpo)}`).toContain(r.estado);
        expect(r.texto).not.toMatch(SIN_TRAZA);
        expect(r.json?.codigosRecuperacion).toBeUndefined();
      }
    }
    // Los dos códigos juntos no se aceptan nunca, aunque ambos sean correctos.
    const ambos = await conToken(sesion.token, 'POST', RUTA_CODIGOS, {
      ...base,
      codigoRecuperacion: cuenta.codigosRecuperacion[1],
    });
    expect(ambos.estado).toBe(400);
  });

  it('JSON roto, enorme, unicode raro y un desafío inventado en confirmar: nunca 500', async () => {
    const { sesion } = await administradoraConSesion();
    const crudos = ['{"contrasena":', `{"contrasena":"${'a'.repeat(2_000_000)}"}`, '\u0000'];
    for (const crudo of crudos) {
      const r = await conToken(sesion.token, 'POST', RUTA_CODIGOS, undefined, { crudo });
      expect([400, 413]).toContain(r.estado);
      expect(r.texto).not.toMatch(SIN_TRAZA);
    }
    const raros = [
      { desafio: 'a'.repeat(43), codigo: '١٢٣٤٥٦' },
      { desafio: '../../etc/passwd', codigo: '123456' },
      { desafio: 'A'.repeat(43), codigo: '‮123456' },
    ];
    for (const cuerpo of raros) {
      const r = await conToken(sesion.token, 'POST', RUTA_CONFIRMAR, cuerpo);
      expect([400, 410]).toContain(r.estado);
      expect(r.texto).not.toMatch(SIN_TRAZA);
    }
  });
});

describe('ver el estado', () => {
  it('cada token ve solo su propia verificación, sin secreto ni códigos, y sin caché', async () => {
    const { sesion } = await administradoraConSesion();
    const mia = await conToken(sesion.token, 'GET', RUTA_ESTADO);
    expect(mia.estado).toBe(200);
    expect(Object.keys(mia.json ?? {}).sort()).toEqual([
      'activa',
      'activadaEn',
      'codigosRestantes',
      'exigida',
    ]);
    expect(mia.json).toMatchObject({ activa: true, codigosRestantes: 10, exigida: true });
    expect(mia.cabeceras['cache-control']).toContain('no-store');
    // Pedir el de otra cuenta por consulta no cambia nada: solo cuenta el token.
    const ajena = `${RUTA_ESTADO}?cuentaId=${inject('entorno').hotelB.miembroId}`;
    expect((await conToken(sesion.token, 'GET', ajena)).json).toEqual(mia.json);
    const recepcion = await entrarComo('hotelA', undefined, 'recepcion');
    const suya = await conToken(recepcion.token, 'GET', RUTA_ESTADO);
    expect(suya.json).toMatchObject({ activa: false, codigosRestantes: 0, exigida: false });
  });

  it('la recepción sin verificación no puede regenerar ni cambiar (409), sin tocar nada', async () => {
    const { token } = await entrarComo('hotelA', undefined, 'recepcion');
    const { contrasena } = inject('entorno').hotelA.recepcion;
    for (const ruta of QUE_CAMBIAN) {
      const r = await conToken(token, 'POST', ruta, { contrasena, codigo: '123456' });
      expect(r.estado).toBe(409);
      expect(r.json?.codigosRecuperacion).toBeUndefined();
    }
  });
});
