import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, PERFIL } from './app-falsa';
import { dia } from './datos-calendario';
import { llegadaDe } from './datos-check-in';
import {
  abrirHoja,
  EN,
  estadoDe,
  firmada,
  FIRMAR,
  HOJA,
  hojaDe,
  impedida,
  medirRecuadro,
  TRAZO,
  VER,
} from './datos-hoja';
import { AUTORIZAR, luz } from './datos-huespedes';

const CON_PIN = { 'GET /api/v1/sesion/yo': () => exito({ ...PERFIL, conPin: true }) };

beforeEach(medirRecuadro);
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const tocar = async (name: string | RegExp) =>
  userEvent.click(await screen.findByRole('button', { name }));
const vista = (firma: object) => ({
  [VER]: () => exito({ hoja: hojaDe(), firma, en: EN }),
});

describe('la hoja de llegada, para recepción (#98)', () => {
  it.each([
    ['falta-huesped', /^Sin los datos del huésped/],
    ['sin-autorizacion', /^Retiró su autorización/],
    ['no-disponible', /^Ahora no podemos guardar firmas/],
  ])('si no se puede firmar (%s) dice por qué, sin botón', async (impide, texto) => {
    abrirHoja(impedida(impide));
    expect(await screen.findByText(texto)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Pedir la firma' })).toBeNull();
  });

  it('a quien aceptó el texto anterior se le lee el nuevo y sigue a firmar', async () => {
    let cubre = false;
    const { de } = abrirHoja(undefined, {
      [HOJA]: () => exito(cubre ? estadoDe() : impedida('falta-permiso')),
      [AUTORIZAR]: () => {
        cubre = true;
        return exito({ ...luz, autorizacion: { ...luz.autorizacion, numero: 2 } });
      },
    });
    await tocar('Pedir la firma');
    expect(await screen.findByText(/^Falta su permiso para guardar la firma/)).toBeVisible();
    await userEvent.click(await screen.findByRole('checkbox'));
    await tocar('Guardar permiso y firmar');
    expect(await screen.findByRole('dialog', { name: 'Hoja de llegada' })).toBeVisible();
    expect(de(AUTORIZAR)[0]?.cuerpo).toMatchObject({
      ...{ canal: 'presencial', previa: 1, versionTexto: '2026-12-25' },
    });
  });

  it('si después de autorizar sigue faltando, lo dice', async () => {
    abrirHoja(impedida('falta-permiso'), { [AUTORIZAR]: () => exito(luz) });
    await tocar('Pedir la firma');
    await userEvent.click(await screen.findByRole('checkbox'));
    await tocar('Guardar permiso y firmar');
    expect(await screen.findByText('Falta su permiso para la firma')).toBeVisible();
  });

  it('si no da el permiso, sigue sin firma', async () => {
    const { de } = abrirHoja(impedida('falta-permiso'));
    await tocar('Pedir la firma');
    await tocar('Seguir sin firma');
    expect(await screen.findByRole('button', { name: 'Pedir la firma' })).toBeVisible();
    expect(de(AUTORIZAR)).toHaveLength(0);
  });

  it('con PIN no se pide el permiso ni se ve la firma', async () => {
    abrirHoja(impedida('falta-permiso'), CON_PIN);
    expect(await screen.findByText(/se pide con contraseña/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Pedir la firma' })).toBeNull();
    cleanup();
    abrirHoja(firmada(), CON_PIN);
    expect(await screen.findByText('Para ver la firma, entra con tu contraseña.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ver la firma' })).toBeNull();
  });

  it('la firma se ve al pedirla y se oculta al salir de la pestaña', async () => {
    const { de } = abrirHoja(firmada(), vista({ tipo: 'trazo', trazos: [TRAZO] }));
    await screen.findByText('Queda registrado quién la ve.');
    expect(de(VER)).toHaveLength(0);
    await tocar('Ver la firma');
    expect(await screen.findByRole('img', { name: 'Firma de Luz Marina Pérez' })).toBeVisible();
    const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    visible.mockRestore();
    await waitFor(() => {
      expect(screen.queryByRole('img', { name: /^Firma de/ })).toBeNull();
    });
  });

  it('si se ocultó la pestaña antes de que llegara, no se muestra', async () => {
    let responder = () => undefined as unknown;
    abrirHoja(firmada(), {
      [VER]: () =>
        new Promise((listo) => {
          responder = () => {
            listo(exito({ hoja: hojaDe(), firma: { tipo: 'nombre', nombre: 'Luz P.' }, en: EN }));
          };
        }),
    });
    await tocar('Ver la firma');
    const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    fireEvent(document, new Event('visibilitychange'));
    visible.mockRestore();
    responder();
    expect(await screen.findByRole('button', { name: 'Ver la firma' })).toBeVisible();
    expect(screen.queryByText('Luz P.')).toBeNull();
  });

  it('quien escribió su nombre se ve así, y se puede ocultar', async () => {
    abrirHoja(firmada(), vista({ tipo: 'nombre', nombre: 'Luz P.' }));
    await tocar('Ver la firma');
    expect(await screen.findByText('Luz P.')).toBeVisible();
    await tocar('Ocultar');
    expect(screen.queryByText('Luz P.')).toBeNull();
  });

  it('si no se puede abrir lo dice; si retiró el permiso ni se ofrece', async () => {
    abrirHoja(firmada(), { [VER]: () => error(503, 'firma.no_disponible') });
    await tocar('Ver la firma');
    expect(await screen.findByText('No pudimos abrir la firma')).toBeVisible();
    cleanup();
    abrirHoja(firmada(false));
    expect(await screen.findByText(/Su firma no se puede ver/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ver la firma' })).toBeNull();
  });

  it('si la hoja no carga se reintenta, sin estorbar el check-in', async () => {
    let falla = true;
    abrirHoja(undefined, { [HOJA]: () => (falla ? error(500) : exito(estadoDe())) });
    expect(await screen.findByText('No pudimos cargar la hoja de llegada')).toBeVisible();
    expect(screen.getByText('Alojado')).toBeVisible();
    falla = false;
    await tocar('Reintentar');
    expect(await screen.findByRole('button', { name: 'Pedir la firma' })).toBeVisible();
  });

  it('de quien ya se fue solo se mira: ni se deshace ni se firma', async () => {
    const llegada = llegadaDe({
      registradaEn: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    });
    const ayer = { entrada: dia(-3), salida: dia(-1), llegada };
    const { de } = abrirHoja(impedida('ya-termino'), {}, ayer);
    expect(await screen.findByText('Sin check-out')).toBeVisible();
    expect(await screen.findByText('No se firmó en pantalla.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Deshacer|Pedir/ })).toBeNull();
    expect(de(FIRMAR)).toHaveLength(0);
  });
});
