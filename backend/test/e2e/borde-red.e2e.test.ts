import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Body, Controller, type INestApplication, Post } from '@nestjs/common';
import { CABECERA_FIRMA, derivarLlaveDeServicio, firmarPeticion } from '@gesthor/firma-borde';
import { afterEach, describe, expect, it } from 'vitest';
import { SoloBorde } from '../../src/compartido/presentacion/seguridad/solo-borde.decorador';
import { configuracionPrueba, crearAppPrueba } from './app-de-prueba';

// Punta a punta por TCP real (ADR-0010): la API escucha en 127.0.0.1 y se le habla con fetch, como lo
// hace el cliente firmado de @gesthor/borde (new URL, sin redirecciones, corte por tiempo). Datos sintéticos.
const SECRETO = 's'.repeat(40);
const ANTERIOR = 'p'.repeat(40);
const RUTA = '/api/v1/salud/borde';
const RUTA_ECO = '/api/v1/prueba-borde-red';

@Controller({ path: 'prueba-borde-red', version: '1' })
class EcoFirmadoRedController {
  @SoloBorde('salud-borde')
  @Post()
  eco(@Body() cuerpo: unknown): unknown {
    return { recibido: cuerpo };
  }
}

/** Firma como el Worker salud-borde: con su llave derivada del maestro que guarda la API. */
async function firmar(metodo: string, ruta: string, cuerpo: string, maestro: string) {
  const secreto = await derivarLlaveDeServicio(maestro, 'salud-borde');
  const r = await firmarPeticion(
    { metodo, ruta, cuerpo },
    { secreto, emisor: 'salud-borde', destino: 'nucleo', ahora: Math.floor(Date.now() / 1000) },
  );
  if (!r.ok) throw new Error(r.error);
  return r.valor;
}

interface Opciones {
  readonly secreto?: string;
  readonly cuerpo?: string;
  readonly cuerpoEnviado?: string;
  readonly cabecera?: string;
}

describe('Worker de borde → API por red real (e2e, ADR-0010)', () => {
  let app: INestApplication | undefined;
  let origen = '';
  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  async function levantar(secretosBorde: string[] = [SECRETO, ANTERIOR]): Promise<void> {
    app = await crearAppPrueba(null, { ...configuracionPrueba, secretosBorde }, [
      EcoFirmadoRedController,
    ]);
    await app.listen(0, '127.0.0.1');
    const http = app.getHttpServer() as Server;
    const { port } = http.address() as AddressInfo;
    origen = `http://127.0.0.1:${String(port)}`;
  }

  async function solicitar(metodo: string, ruta: string, o: Opciones = {}): Promise<Response> {
    const cuerpo = o.cuerpo ?? '';
    const cabecera = o.cabecera ?? (await firmar(metodo, ruta, cuerpo, o.secreto ?? SECRETO));
    const enviado = o.cuerpoEnviado ?? cuerpo;
    return fetch(new URL(ruta, origen), {
      method: metodo,
      headers: {
        [CABECERA_FIRMA]: cabecera,
        accept: 'application/json',
        ...(enviado ? { 'content-type': 'application/json' } : {}),
      },
      ...(enviado ? { body: enviado } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
  }

  it('con el secreto compartido el núcleo responde 200 {estado: ok} (lo que el Worker clasifica como conectado)', async () => {
    await levantar();
    for (const secreto of [SECRETO, ANTERIOR]) {
      const r = await solicitar('GET', RUTA, { secreto });
      expect(r.status).toBe(200);
      expect(await r.json()).toEqual({ estado: 'ok' });
    }
  });

  it('con otro secreto responde 401 sin motivo, con cabeceras de seguridad', async () => {
    await levantar();
    const r = await solicitar('GET', RUTA, { secreto: 'z'.repeat(40) });
    expect(r.status).toBe(401);
    const texto = await r.text();
    expect(texto).not.toMatch(/firma|nonce|secreto|hmac/i);
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    expect(r.headers.get('x-powered-by')).toBeNull();
    expect(r.headers.get('x-request-id')).toBeTruthy();
  });

  it('sin secreto configurado en la API, una firma correcta también recibe 401', async () => {
    await levantar([]);
    expect((await solicitar('GET', RUTA)).status).toBe(401);
  });

  it('la misma petición repetida en paralelo se acepta exactamente una vez', async () => {
    await levantar();
    const cabecera = await firmar('GET', RUTA, '', SECRETO);
    const estados = await Promise.all(
      Array.from({ length: 12 }, () => solicitar('GET', RUTA, { cabecera }).then((r) => r.status)),
    );
    expect(estados.filter((e) => e === 200)).toHaveLength(1);
    expect(estados.filter((e) => e === 401)).toHaveLength(11);
  });

  it('peticiones distintas en paralelo pasan todas: los nonces no chocan', async () => {
    await levantar();
    const estados = await Promise.all(
      Array.from({ length: 12 }, () => solicitar('GET', RUTA).then((r) => r.status)),
    );
    expect(estados.every((e) => e === 200)).toBe(true);
  });

  it('un POST con tildes, centavos y texto largo llega íntegro; si se altera en el camino, 401', async () => {
    await levantar();
    const datos = {
      monto: '1999999.99',
      nota: `Habitación «Ñandú» — señor O'Brien & cía <b> ${'á'.repeat(2000)}`,
    };
    const cuerpo = JSON.stringify(datos);
    const ok = await solicitar('POST', RUTA_ECO, { cuerpo });
    expect(ok.status).toBe(201);
    expect(await ok.json()).toEqual({ recibido: datos });
    const alterado = cuerpo.replace('1999999.99', '1999999.98');
    const r = await solicitar('POST', RUTA_ECO, { cuerpo, cuerpoEnviado: alterado });
    expect(r.status).toBe(401);
  });

  it('una firma de una ruta no sirve para otra ni para otro método', async () => {
    await levantar();
    const deGet = await firmar('GET', RUTA, '', SECRETO);
    expect((await solicitar('GET', `${RUTA}?x=1`, { cabecera: deGet })).status).toBe(401);
    expect((await solicitar('POST', RUTA_ECO, { cabecera: deGet, cuerpo: '{}' })).status).toBe(401);
  });
});
