import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { VALORES_VACIOS, type ValoresRegistro } from '../dominio/formulario-registro';
import type { ServicioRegistro } from './puertos/servicio-registro';
import { crearRegistrarEmpresa } from './registrar-empresa';

const VALORES_VALIDOS: ValoresRegistro = {
  'empresa.nit': '800197268',
  'empresa.razonSocial': 'Hotel Prueba S.A.S.',
  'sede.nombre': 'Hotel Prueba',
  'sede.departamento': '05',
  'sede.ciudad': '05001',
  'sede.habitaciones': '12',
  'dueno.nombre': 'Ana Gómez',
  'dueno.correo': 'Ana@Hotel.co',
  'dueno.contrasena': 'una frase larga y mía',
};

function servicio(respuesta: Awaited<ReturnType<ServicioRegistro['registrar']>>) {
  return { registrar: vi.fn<ServicioRegistro['registrar']>().mockResolvedValue(respuesta) };
}

describe('crearRegistrarEmpresa', () => {
  it('un formulario con errores nunca sale del navegador', async () => {
    const puerto = servicio(exito(undefined));
    const resultado = await crearRegistrarEmpresa(puerto)(VALORES_VACIOS, null);
    expect(resultado.ok).toBe(false);
    expect(!resultado.ok && resultado.error.tipo).toBe('campos');
    expect(puerto.registrar).not.toHaveBeenCalled();
  });

  it('envía la solicitud validada y confirma con el correo y el hotel', async () => {
    const puerto = servicio(exito(undefined));
    await expect(crearRegistrarEmpresa(puerto)(VALORES_VALIDOS, 'token-1')).resolves.toEqual(
      exito({ correo: 'ana@hotel.co', hotel: 'Hotel Prueba' }),
    );
    expect(puerto.registrar.mock.calls[0]?.[0].dueno.correo).toBe('ana@hotel.co');
    expect(puerto.registrar.mock.calls[0]?.[1]).toBe('token-1');
  });

  it('entrega tal cual el error del servicio', async () => {
    const puerto = servicio(fallo({ tipo: 'cerrado' }));
    await expect(crearRegistrarEmpresa(puerto)(VALORES_VALIDOS, 'token-1')).resolves.toEqual(
      fallo({ tipo: 'cerrado' }),
    );
  });
});
