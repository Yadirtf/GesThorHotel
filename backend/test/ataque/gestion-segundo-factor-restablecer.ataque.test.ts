import { randomUUID } from 'node:crypto';
import { describe, expect, inject, it } from 'vitest';
import {
  administradoraConSesion,
  conToken,
  credencialesDueno,
  miembroDe,
  RUTA_CAMBIO,
  rutaRestablecer,
  sigueViva,
} from './apoyo-gestion-segundo-factor';
import { codigoMalo, desafioDe, enBase, entrarCon, SIN_TRAZA } from './apoyo-segundo-factor';
import { entrarComo } from './cliente';
import { codigoVigente } from './segundo-factor-sembrado';

/** Ataques a restablecer la verificación de otro miembro (#176): solo un dueño, solo en su hotel. */
const tieneFactor = async (cuentaId: string) =>
  (await enBase('SELECT 1 FROM plataforma.segundos_factores WHERE cuenta_id = $1', [cuentaId]))
    .length === 1;
const dueno = async (hotel: 'hotelA' | 'hotelB') => {
  const { token } = await entrarComo(hotel);
  return {
    token,
    restablecer: async (
      miembroId: string,
      cuerpo?: object,
      sede = inject('entorno')[hotel].sedeId,
    ) =>
      conToken(
        token,
        'POST',
        rutaRestablecer(miembroId),
        cuerpo ?? (await credencialesDueno(hotel)),
        {
          sede,
        },
      ),
  };
};

describe('quién puede restablecer', () => {
  it('ni la administradora ni la recepción, aunque den su contraseña y su código (403)', async () => {
    const objetivo = await administradoraConSesion();
    const miembro = await miembroDe(objetivo.cuenta.cuentaId);
    const { hotelA } = inject('entorno');
    for (const quien of ['administrador', 'recepcion'] as const) {
      const { token } = await entrarComo('hotelA', undefined, quien);
      const cred = hotelA[quien];
      const codigo = cred.secretoTotp
        ? await codigoVigente(cred.miembroId, cred.secretoTotp)
        : '123456';
      const r = await conToken(
        token,
        'POST',
        rutaRestablecer(miembro),
        {
          contrasena: cred.contrasena,
          codigo,
        },
        { sede: hotelA.sedeId },
      );
      expect(r.estado, quien).toBe(403);
    }
    expect(await tieneFactor(objetivo.cuenta.cuentaId)).toBe(true);
    expect(await sigueViva(objetivo.sesion)).toEqual({ token: 200, refresh: 200 });
  });

  it('la dueña de otra empresa no alcanza a un miembro ajeno (404), ni con la sede ajena (403)', async () => {
    const objetivo = await administradoraConSesion();
    const miembro = await miembroDe(objetivo.cuenta.cuentaId);
    const b = await dueno('hotelB');
    const r = await b.restablecer(miembro);
    expect(r.estado).toBe(404);
    expect(r.texto).not.toMatch(SIN_TRAZA);
    const conSedeAjena = await b.restablecer(miembro, undefined, inject('entorno').hotelA.sedeId);
    expect([403, 404]).toContain(conSedeAjena.estado);
    expect(await tieneFactor(objetivo.cuenta.cuentaId)).toBe(true);
    expect(await sigueViva(objetivo.sesion)).toEqual({ token: 200, refresh: 200 });
  });

  it('a sí misma no (409): eso es cambiar de celular', async () => {
    const a = await dueno('hotelA');
    const r = await a.restablecer(inject('entorno').hotelA.miembroId);
    expect(r.estado).toBe(409);
    expect(r.json?.codigo).toBe('equipo.a_si_mismo');
  });

  it('ids raros o inexistentes: 404 sin traza y sin tocar nada', async () => {
    const a = await dueno('hotelA');
    for (const id of [
      randomUUID(),
      'no-es-uuid',
      "1' OR '1'='1",
      '%00',
      inject('entorno').hotelB.miembroId,
    ]) {
      const r = await a.restablecer(encodeURIComponent(id));
      expect(r.estado, id).toBe(404);
      expect(r.texto).not.toMatch(SIN_TRAZA);
    }
  });

  it('una cuenta que también es del hotel B no se restablece desde el A (409)', async () => {
    const objetivo = await administradoraConSesion();
    await enBase('INSERT INTO plataforma.pertenencias (cuenta_id, empresa_id) VALUES ($1, $2)', [
      objetivo.cuenta.cuentaId,
      inject('entorno').hotelB.empresaId,
    ]);
    const r = await (await dueno('hotelA')).restablecer(await miembroDe(objetivo.cuenta.cuentaId));
    expect(r.estado).toBe(409);
    expect(r.json?.codigo).toBe('equipo.cuenta_compartida');
    expect(await tieneFactor(objetivo.cuenta.cuentaId)).toBe(true);
  });

  it('quien no tiene verificación: 409', async () => {
    const a = await dueno('hotelA');
    const r = await a.restablecer(inject('entorno').hotelA.recepcion.miembroId);
    expect(r.estado).toBe(409);
    expect(r.json?.codigo).toBe('equipo.sin_verificacion');
  });
});

describe('la dueña con la sesión robada', () => {
  it('sin su contraseña o con un código malo: 403 (nunca 401) y el objetivo intacto', async () => {
    const objetivo = await administradoraConSesion();
    const miembro = await miembroDe(objetivo.cuenta.cuentaId);
    const a = await dueno('hotelA');
    const { contrasena, codigo } = await credencialesDueno('hotelA');
    const malos = [
      { contrasena: 'adivina', codigo },
      {
        contrasena,
        codigo: codigoMalo(Buffer.from(inject('entorno').hotelA.secretoTotp ?? '', 'hex')),
      },
      { contrasena, codigoRecuperacion: objetivo.cuenta.codigosRecuperacion[0] },
    ];
    for (const cuerpo of malos) {
      const r = await a.restablecer(miembro, cuerpo);
      expect(r.estado).toBe(403);
    }
    const campos = await a.restablecer(miembro, { contrasena, codigo, empresaId: randomUUID() });
    expect(campos.estado).toBe(400);
    expect(await tieneFactor(objetivo.cuenta.cuentaId)).toBe(true);
    expect(await sigueViva(objetivo.sesion)).toEqual({ token: 200, refresh: 200 });
  });

  it('errores de objetivo con credenciales válidas no cierran el freno de la dueña', async () => {
    const a = await dueno('hotelA');
    const cuerpo = await credencialesDueno('hotelA');
    for (let i = 0; i < 6; i += 1) {
      const r = await a.restablecer(randomUUID(), cuerpo);
      expect(r.estado, `intento ${i + 1}`).toBe(404);
    }
  });
});

describe('restablecer de verdad', () => {
  it('borra el factor, cierra todas sus sesiones, gasta su cambio pendiente y al entrar pide inscribir', async () => {
    const objetivo = await administradoraConSesion();
    const miembro = await miembroDe(objetivo.cuenta.cuentaId);
    const pendiente = await conToken(objetivo.sesion.token, 'POST', RUTA_CAMBIO, {
      contrasena: objetivo.cuenta.contrasena,
      codigoRecuperacion: objetivo.cuenta.codigosRecuperacion[0],
    });
    expect(pendiente.estado).toBe(200);
    const a = await dueno('hotelA');
    const r = await a.restablecer(miembro);
    expect(r.estado).toBe(204);
    expect(await tieneFactor(objetivo.cuenta.cuentaId)).toBe(false);
    expect(await sigueViva(objetivo.sesion)).toEqual({ token: 401, refresh: 401 });
    const vivos = await enBase(
      'SELECT 1 FROM plataforma.desafios_acceso WHERE cuenta_id = $1 AND usado_en IS NULL',
      [objetivo.cuenta.cuentaId],
    );
    expect(vivos).toHaveLength(0);
    const { cuenta } = objetivo;
    desafioDe(await entrarCon(cuenta.usuario, cuenta.contrasena), 'inscribir-segundo-factor');
    // Repetirlo ya no tiene sobre qué actuar.
    expect((await a.restablecer(miembro)).estado).toBe(409);
    // La dueña conserva su sesión.
    expect((await conToken(a.token, 'GET', '/api/v1/sesion/yo')).estado).toBe(200);
  });
});
