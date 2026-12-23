import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { cancelar, correr } from './apoyo-cambios';
import { entrarCon, marcado, type Marcado, type Sesion } from './apoyo-dispositivos';
import {
  anotados,
  cargar,
  consumo,
  desdeHoy,
  folioDe,
  limpiarFolios,
  niega,
  pagar,
  pago,
  sinAnotar,
  sinFuga,
  ver,
} from './apoyo-folios';
import { consultar } from './apoyo-habitaciones';
import type { Llamar } from './apoyo-invitaciones';
import { abrirConPin, limpiarPines, type Persona, personaConPin } from './apoyo-pin';
import { conToken, despedir, enVenta, recepcionistas, RESERVAS } from './apoyo-reservas';
import { como } from './apoyo-sedes';
import { ipNueva, pedir, usarIpsDesde } from './cliente';

/** La cuenta desde un equipo compartido con PIN (#86, ADR-0024 punto 8): consumos sí, dinero no. */
const { hotelA } = inject('entorno');
const playa = hotelA.sedeSinRol;
const CON_CLAVE = 'cuenta.requiere_contrasena';
let dueno: Sesion;
let caja: Marcado;
let luis: Persona & { sesion: Sesion };
let sesion: Sesion;
let conPin: Llamar;
let conClave: Llamar;
let tipoId: string;

usarIpsDesde(4352);
beforeAll(async () => {
  await limpiarPines();
  await limpiarFolios();
  dueno = await entrarCon(hotelA);
  ({ tipoId } = await enVenta(await como('dueno'), 8));
  caja = await marcado(dueno.token);
  luis = await personaConPin();
  await consultar(
    `INSERT INTO roles_sede (empresa_id, miembro_id, sede_id, rol) VALUES ($1, $2, $3, 'recepcion')`,
    [hotelA.empresaId, luis.miembroId, playa],
  );
  sesion = await abrirConPin(caja.cookie, luis);
  conPin = conToken(sesion.token, hotelA.sedeId);
  conClave = (await recepcionistas(1))[0]!.llamar;
});
afterAll(async () => {
  await despedir();
  await limpiarPines();
  await limpiarFolios();
  await consultar('DELETE FROM roles_sede WHERE miembro_id = $1', [luis.miembroId]);
});

describe('con PIN', () => {
  it('ve la cuenta y agrega un consumo, pero no paga: ni bueno, ni malo, ni repetido', async () => {
    const id = await desdeHoy(conPin, tipoId);
    sinFuga(await ver(conPin, id), 200, 'ver');
    sinFuga(await cargar(conPin, id), 200, 'consumo');
    const ya = pago({ monto: '1000.00', saldoVisto: '245000.00' });
    sinFuga(await pagar(conClave, id, ya), 200, 'con contraseña');
    await sinAnotar(async () => {
      const bueno = pago({ monto: '1.00', saldoVisto: '244000.00' });
      for (const cuerpo of [bueno, ya, {}]) niega(await pagar(conPin, id, cuerpo), 403, CON_CLAVE);
      const { movimientoId } = bueno;
      sinFuga(await cargar(conPin, id, { ...bueno, tipo: 'pago' }), 400, 'pago por consumos');
      const negativo = consumo({ movimientoId, monto: '-1000.00' });
      sinFuga(await cargar(conPin, id, negativo), 400, 'consumo negativo');
    });
    expect((await anotados(id)).map((m) => m.tipo)).toEqual(['consumo', 'pago']);
  });

  it('con trucos de ruta o de método tampoco paga', async () => {
    const id = await desdeHoy(conPin, tipoId);
    await sinAnotar(async () => {
      for (const [metodo, ruta] of [
        ['POST', `${folioDe(id)}/pagos/`],
        ['POST', `${folioDe(id)}/PAGOS`],
        ['POST', `${folioDe(id)}//pagos`],
        ['POST', `${folioDe(id)}/consumos/../pagos`],
        ['POST', `${folioDe(id)}/consumos%2f..%2fpagos`],
        ['PUT', `${folioDe(id)}/pagos`],
        ['PATCH', `${folioDe(id)}/consumos`],
        ['DELETE', folioDe(id)],
      ] as const) {
        const r = await pedir(metodo, ruta, {
          cuerpo: pago(),
          cabeceras: {
            Authorization: `Bearer ${sesion.token}`,
            'X-Gesthor-Sede': hotelA.sedeId,
            'X-HTTP-Method-Override': 'POST',
          },
          desde: ipNueva(),
        });
        expect([403, 404], `${metodo} ${ruta}: ${r.texto}`).toContain(r.estado);
      }
    });
  });

  it('una que ya terminó o se canceló responde como si no existiera; con contraseña se ve', async () => {
    const pasada = await desdeHoy(conPin, tipoId);
    const cancelada = await desdeHoy(conPin, tipoId);
    const uno = consumo();
    sinFuga(await cargar(conPin, pasada, uno), 200, 'antes de terminar');
    await correr(pasada, -3, -1);
    sinFuga(await cancelar(conClave, cancelada), 200, 'cancelar');
    const nada = await ver(conPin, crypto.randomUUID());
    await sinAnotar(async () => {
      for (const id of [pasada, cancelada]) {
        const r = await ver(conPin, id);
        niega(r, 404, 'folio.reserva_no_encontrada');
        expect(r.texto).toBe(nada.texto);
        niega(await cargar(conPin, id), 404, 'folio.reserva_no_encontrada');
        sinFuga(await conPin('GET', `${RESERVAS}/${id}`), 404, 'reserva');
        sinFuga(await ver(conClave, id), 200, 'con contraseña');
        sinFuga(await conClave('GET', `${RESERVAS}/${id}`), 200, 'reserva con contraseña');
      }
      // El mismo que ya anotó sí le responde, o lo cobraría otra vez por fuera; en otra reserva, no.
      sinFuga(await cargar(conPin, pasada, uno), 200, 'reintento');
      niega(await cargar(conPin, cancelada, uno), 404, 'folio.reserva_no_encontrada');
    });
  });

  it('en otra sede donde también trabaja: 403; sin el equipo, 401', async () => {
    const id = await desdeHoy(conPin, tipoId);
    await sinAnotar(async () => {
      const enPlaya = conToken(sesion.token, playa);
      for (const r of [await ver(enPlaya, id), await cargar(enPlaya, id)]) sinFuga(r, 403, 'sede');
      const duena = conToken(dueno.token, hotelA.sedeId);
      const quitar = await duena('POST', `/api/v1/dispositivos/${caja.id}/revocar`);
      expect(quitar.estado, quitar.texto).toBeLessThan(300);
      for (const r of [await ver(conPin, id), await cargar(conPin, id)]) sinFuga(r, 401, 'equipo');
    });
  });
});
