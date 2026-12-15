import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import { ProveedorSesion } from './contexto-sesion';
import { MenuCuenta } from './menu-cuenta';
import { PaginaEntrar } from './pagina-entrar';

const PERFIL = { nombre: 'Ana Gómez', correo: 'ana@hotel.co', empresaId: 'e1' };
const VENCE = new Date(Date.now() + 10 * 60_000);

function casosFalsos(cambios: Partial<CasosSesion> = {}): CasosSesion {
  return {
    entrar: vi
      .fn<CasosSesion['entrar']>()
      .mockResolvedValue(exito({ perfil: PERFIL, venceEn: VENCE })),
    recuperar: vi.fn<CasosSesion['recuperar']>().mockResolvedValue(fallo({ tipo: 'terminada' })),
    renovar: vi.fn<CasosSesion['renovar']>().mockResolvedValue(exito(VENCE)),
    salir: vi.fn<CasosSesion['salir']>().mockResolvedValue(exito(undefined)),
    ...cambios,
  };
}

function renderizar(casos: CasosSesion, correoInicial = '') {
  const alEntrar = vi.fn();
  const alSalir = vi.fn();
  const vista = render(
    <QueryClientProvider client={new QueryClient()}>
      <ProveedorSesion dependencias={{ casos }}>
        <header>
          <MenuCuenta enlaceEntrar={<a href="/entrar">Entrar</a>} alSalir={alSalir} />
        </header>
        <main>
          <PaginaEntrar
            correoInicial={correoInicial}
            alEntrar={alEntrar}
            pie={<a href="/r">Regístralo</a>}
          />
        </main>
      </ProveedorSesion>
    </QueryClientProvider>,
  );
  return { usuario: userEvent.setup(), alEntrar, alSalir, ...vista };
}

const correo = () => screen.getByRole('textbox', { name: /Correo/ });
const contrasena = () => screen.getByLabelText(/^Contraseña/);
const botonEntrar = () => screen.getByRole('button', { name: 'Entrar' });

describe('PaginaEntrar', () => {
  it('enfoca el correo; vacío no llama a la API y marca ambos campos', async () => {
    const casos = casosFalsos();
    const { usuario } = renderizar(casos);
    expect(correo()).toHaveFocus();
    await usuario.click(botonEntrar());
    expect(casos.entrar).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe tu correo')).toBeInTheDocument();
    expect(screen.getByText('Escribe tu contraseña')).toBeInTheDocument();
    expect(correo()).toHaveFocus();
  });

  it('con el correo ya escrito (desde el registro) enfoca la contraseña', () => {
    renderizar(casosFalsos(), 'ana@hotel.co');
    expect(correo()).toHaveValue('ana@hotel.co');
    expect(contrasena()).toHaveFocus();
  });

  it('entra, avisa a la ruta y el encabezado muestra quién entró y «Salir»', async () => {
    const casos = casosFalsos();
    const { usuario, alEntrar, alSalir } = renderizar(casos);
    await usuario.type(correo(), ' ana@hotel.co ');
    await usuario.type(contrasena(), 'una frase segura{Enter}');
    await waitFor(() => {
      expect(alEntrar).toHaveBeenCalledWith(PERFIL);
    });
    expect(casos.entrar).toHaveBeenCalledWith({
      correo: 'ana@hotel.co',
      contrasena: 'una frase segura',
    });
    expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Salir' }));
    await waitFor(() => {
      expect(alSalir).toHaveBeenCalled();
    });
    expect(casos.salir).toHaveBeenCalledOnce();
    expect(screen.getByRole('link', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('contraseña equivocada: avisa sin decir si el correo existe, la borra y la enfoca', async () => {
    const casos = casosFalsos({
      entrar: vi.fn().mockResolvedValue(fallo({ tipo: 'credenciales' })),
    });
    const { usuario } = renderizar(casos);
    await usuario.type(correo(), 'ana@hotel.co');
    await usuario.type(contrasena(), 'otra cosa{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'El correo o la contraseña no coinciden',
    );
    expect(contrasena()).toHaveValue('');
    expect(contrasena()).toHaveFocus();
    expect(correo()).toHaveValue('ana@hotel.co');
  });

  it('bloqueada: muestra cuánto esperar con el texto de la API y el aviso toma el foco', async () => {
    const mensaje = 'Por seguridad, espera 1 minuto antes de volver a intentar';
    const casos = casosFalsos({
      entrar: vi.fn().mockResolvedValue(fallo({ tipo: 'bloqueada', mensaje })),
    });
    const { usuario } = renderizar(casos);
    await usuario.type(correo(), 'ana@hotel.co');
    await usuario.type(contrasena(), 'x{Enter}');
    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent(mensaje);
    expect(aviso.parentElement).toHaveFocus();
    expect(contrasena()).toHaveValue('x');
  });

  it('si no se pudo cerrar la sesión en el servidor lo dice y sigue dentro', async () => {
    const casos = casosFalsos({
      recuperar: vi.fn().mockResolvedValue(exito({ perfil: PERFIL, venceEn: VENCE })),
      salir: vi.fn().mockResolvedValue(fallo({ tipo: 'sin-conexion' })),
    });
    const { usuario, alSalir } = renderizar(casos);
    await usuario.click(await screen.findByRole('button', { name: 'Salir' }));
    expect(await screen.findByText('No pudimos cerrar tu sesión')).toBeInTheDocument();
    expect(alSalir).not.toHaveBeenCalled();
    expect(screen.getByText('Ana Gómez')).toBeInTheDocument();
  });

  it('si la cookie sigue viva, recupera la sesión al abrir sin pedir nada', async () => {
    const casos = casosFalsos({
      recuperar: vi.fn().mockResolvedValue(exito({ perfil: PERFIL, venceEn: VENCE })),
    });
    renderizar(casos);
    expect(await screen.findByText('Ana Gómez')).toBeInTheDocument();
  });

  it('no tiene violaciones de accesibilidad, ni con errores visibles', async () => {
    const { usuario, container } = renderizar(casosFalsos());
    await usuario.click(botonEntrar());
    const resultado = await axe.run(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(resultado.violations.map((v) => v.id)).toEqual([]);
  });
});
