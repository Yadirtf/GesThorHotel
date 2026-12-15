import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import type { EventosReto, RetoHumano } from '@/compartido/dominio/reto-humano';

import type { RegistrarEmpresa } from '../aplicacion/registrar-empresa';
import { ProveedorRegistro } from './contexto-registro';
import { PaginaRegistro } from './pagina-registro';

function renderizar(registrar: RegistrarEmpresa, retoHumano: RetoHumano | null = null) {
  const usuario = userEvent.setup();
  const vista = render(
    <QueryClientProvider client={new QueryClient()}>
      <ProveedorRegistro dependencias={{ registrarEmpresa: registrar, retoHumano }}>
        <main>
          <PaginaRegistro despuesDeRegistrar={() => <a href="/">Volver al inicio</a>} />
        </main>
      </ProveedorRegistro>
    </QueryClientProvider>,
  );
  return { usuario, ...vista };
}

const campo = (nombre: RegExp | string) => screen.getByRole('textbox', { name: nombre });
const lista = (nombre: RegExp) => screen.getByRole('combobox', { name: nombre });

async function llenarTodo(usuario: ReturnType<typeof userEvent.setup>) {
  await usuario.type(campo(/NIT de la empresa/), '800197268');
  await usuario.type(campo(/Razón social/), 'Hotel Prueba S.A.S.');
  await usuario.type(campo(/Nombre del hotel/), 'Hotel Prueba');
  await usuario.selectOptions(lista(/Departamento/), 'Putumayo');
  await usuario.selectOptions(lista(/Ciudad o municipio/), 'Villagarzón');
  await usuario.type(campo(/Habitaciones/), '12');
  await usuario.type(campo(/Tu nombre/), 'Ana Gómez');
  await usuario.type(campo(/Correo/), 'ana@hotel.co');
  await usuario.type(screen.getByLabelText(/^Contraseña/), 'una frase larga y mía');
}

describe('PaginaRegistro', () => {
  it('muestra el dígito de verificación del NIT mientras se escribe', async () => {
    const { usuario } = renderizar(vi.fn());
    await usuario.type(campo(/NIT de la empresa/), '800197268');
    expect(screen.getByText(/NIT 800\.197\.268-4/)).toBeInTheDocument();
  });

  it('pregunta si el último dígito es el de verificación pegado', async () => {
    const { usuario } = renderizar(vi.fn());
    await usuario.type(campo(/NIT de la empresa/), '9003739134');
    expect(screen.getByText(/tu NIT es 900\.373\.913-4/)).toBeInTheDocument();
  });

  it('al enviar vacío no llama a la API, resume los errores y enfoca el primer campo', async () => {
    const registrar = vi.fn<RegistrarEmpresa>();
    const { usuario } = renderizar(registrar);
    await usuario.click(screen.getByRole('button', { name: 'Registrar mi hotel' }));

    expect(registrar).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Hay 8 datos por corregir');
    expect(campo(/NIT de la empresa/)).toHaveFocus();
    expect(campo(/NIT de la empresa/)).toHaveAccessibleDescription(/Escribe el NIT de la empresa/);
  });

  it('desde el resumen lleva al campo con error', async () => {
    const { usuario } = renderizar(vi.fn());
    await usuario.click(screen.getByRole('button', { name: 'Registrar mi hotel' }));
    await usuario.click(screen.getByRole('button', { name: 'Escribe tu nombre completo' }));
    expect(campo(/Tu nombre/)).toHaveFocus();
  });

  it('la ciudad se elige de la lista del departamento y se vacía al cambiarlo', async () => {
    const { usuario } = renderizar(vi.fn());
    const ciudad = lista(/Ciudad o municipio/);
    expect(ciudad).toBeDisabled();

    await usuario.selectOptions(lista(/Departamento/), 'Putumayo');
    expect(ciudad).toBeEnabled();
    expect(screen.getByRole('option', { name: 'Villagarzón' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Medellín' })).not.toBeInTheDocument();
    await usuario.selectOptions(ciudad, 'Villagarzón');
    expect(ciudad).toHaveValue('86885');

    await usuario.selectOptions(lista(/Departamento/), 'Antioquia');
    expect(ciudad).toHaveValue('');
    expect(ciudad).toHaveAccessibleDescription('Ahora elige la ciudad de Antioquia.');
    expect(screen.getByRole('option', { name: 'Medellín' })).toBeInTheDocument();
  });

  it('Bogotá, que tiene una sola ciudad, la deja elegida', async () => {
    const { usuario } = renderizar(vi.fn());
    await usuario.selectOptions(lista(/Departamento/), 'Bogotá, D.C.');
    expect(lista(/Ciudad o municipio/)).toHaveValue('11001');
  });

  it('registra y confirma con el correo para entrar', async () => {
    const registrar = vi
      .fn<RegistrarEmpresa>()
      .mockResolvedValue(exito({ correo: 'ana@hotel.co', hotel: 'Hotel Prueba' }));
    const { usuario } = renderizar(registrar);
    await llenarTodo(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar mi hotel' }));

    const titulo = await screen.findByRole('heading', { name: /Hotel Prueba ya está/ });
    expect(titulo).toHaveFocus();
    expect(screen.getByText('ana@hotel.co')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toBeInTheDocument();
  });

  it('marca el NIT ya registrado y borra el error en cuanto se corrige', async () => {
    const registrar = vi
      .fn<RegistrarEmpresa>()
      .mockResolvedValue(
        fallo({ tipo: 'campos', campos: { 'empresa.nit': 'Ese NIT ya tiene una cuenta' } }),
      );
    const { usuario } = renderizar(registrar);
    await llenarTodo(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar mi hotel' }));

    const nit = campo(/NIT de la empresa/);
    expect(await screen.findAllByText('Ese NIT ya tiene una cuenta')).not.toHaveLength(0);
    expect(nit).toHaveFocus();
    await usuario.clear(nit);
    await usuario.type(nit, '890903938');
    expect(screen.queryByText('Ese NIT ya tiene una cuenta')).not.toBeInTheDocument();
  });

  it('si el registro está cerrado lo dice y conserva lo escrito', async () => {
    const { usuario } = renderizar(
      vi.fn<RegistrarEmpresa>().mockResolvedValue(fallo({ tipo: 'cerrado' })),
    );
    await llenarTodo(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar mi hotel' }));

    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('todavía no está abierto');
    // En el celular el aviso queda lejos del botón: toma el foco para que no parezca que nada pasó.
    expect(aviso.parentElement).toHaveFocus();
    expect(campo(/Razón social/)).toHaveValue('Hotel Prueba S.A.S.');
  });

  it('permite ver la contraseña sin enviar el formulario', async () => {
    const registrar = vi.fn<RegistrarEmpresa>();
    const { usuario } = renderizar(registrar);
    const contrasena = screen.getByLabelText(/^Contraseña/);
    expect(contrasena).toHaveAttribute('type', 'password');
    await usuario.click(screen.getByRole('button', { name: 'Mostrar contraseña' }));
    expect(contrasena).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Ocultar contraseña' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(registrar).not.toHaveBeenCalled();
  });

  it('no tiene violaciones de accesibilidad con errores a la vista (axe)', async () => {
    const { usuario, container } = renderizar(vi.fn());
    await usuario.click(screen.getByRole('button', { name: 'Registrar mi hotel' }));
    const resultado = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(resultado.violations.map((v) => v.id)).toEqual([]);
  });

  it('con Turnstile, si envía antes de resolver el reto, el registro sale solo al resolverlo', async () => {
    const montajes: EventosReto[] = [];
    const reto: RetoHumano = {
      montar: (_contenedor, { accion }, eventos) => {
        expect(accion).toBe('registro');
        montajes.push(eventos);
        return () => undefined;
      },
    };
    const registrar = vi
      .fn<RegistrarEmpresa>()
      .mockResolvedValueOnce(fallo({ tipo: 'verificacion' }))
      .mockResolvedValue(exito({ correo: 'ana@hotel.co', hotel: 'Hotel Prueba' }));
    const { usuario } = renderizar(registrar, reto);
    expect(screen.getByRole('group', { name: 'Verificación de seguridad' })).toBeInTheDocument();
    await llenarTodo(usuario);
    await usuario.click(screen.getByRole('button', { name: 'Registrar mi hotel' }));
    expect(registrar).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Verificando…' })).toHaveAttribute('aria-disabled');
    expect(screen.getByText(/Enviaremos el registro en cuanto termine/)).toBeInTheDocument();

    act(() => {
      montajes.at(-1)?.alResolver('token-1');
    });
    await waitFor(() => {
      expect(registrar).toHaveBeenCalledWith(expect.anything(), 'token-1');
    });
    expect(
      await screen.findByText('No pudimos confirmar que no eres un robot'),
    ).toBeInTheDocument();
    // El token ya se gastó: la casilla se monta de nuevo y el siguiente envío espera otro.
    expect(montajes).toHaveLength(2);
    act(() => {
      montajes.at(-1)?.alResolver('token-2');
    });
    await usuario.click(screen.getByRole('button', { name: 'Registrar mi hotel' }));
    await waitFor(() => {
      expect(registrar).toHaveBeenLastCalledWith(expect.anything(), 'token-2');
    });
  });

  it('si la verificación no carga lo dice y deja reintentarla', async () => {
    const montajes: EventosReto[] = [];
    const reto: RetoHumano = {
      montar: (_c, _o, eventos) => {
        montajes.push(eventos);
        return () => undefined;
      },
    };
    const { usuario } = renderizar(vi.fn<RegistrarEmpresa>(), reto);
    act(() => {
      montajes.at(-1)?.alFallar({ tipo: 'carga' });
    });
    expect(screen.getByText('No pudimos cargar la verificación')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Reintentar la verificación' }));
    expect(montajes).toHaveLength(2);
    expect(screen.queryByText('No pudimos cargar la verificación')).not.toBeInTheDocument();
  });
});
