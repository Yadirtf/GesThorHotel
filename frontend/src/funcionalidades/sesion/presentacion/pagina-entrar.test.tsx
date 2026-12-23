import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import type { EventosReto, RetoHumano } from '@/compartido/dominio/reto-humano';

import type { CasosSesion } from '../aplicacion/casos-sesion';
import type { Pestanas } from '../aplicacion/puertos/pestanas';
import { ProveedorSesion } from './contexto-sesion';
import { AvisoSalida, MenuCuenta } from './menu-cuenta';
import { useSalida } from './use-salida';
import { PaginaEntrar } from './pagina-entrar';

const PESTANAS: Pestanas = {
  ultimoUso: () => null,
  anotarUso: vi.fn(),
  avisarCierre: vi.fn(),
  alCerrarOtra: () => () => undefined,
  cierrePendiente: () => false,
  fijarCierrePendiente: vi.fn(),
};

const EQUIPO_PROPIO = { dispositivo: null, conPin: false, operador: false };
const PERFIL = { nombre: 'Ana Gómez', correo: 'ana@hotel.co', empresaId: 'e1', ...EQUIPO_PROPIO };
const VENCE = new Date(Date.now() + 10 * 60_000);

function casosFalsos(cambios: Partial<CasosSesion> = {}): CasosSesion {
  return {
    entrar: vi
      .fn<CasosSesion['entrar']>()
      .mockResolvedValue(exito({ tipo: 'abierta', sesion: { perfil: PERFIL, venceEn: VENCE } })),
    pareceCompartido: () => false,
    personas: vi.fn<CasosSesion['personas']>().mockResolvedValue(exito(null)),
    entrarConPin: vi.fn<CasosSesion['entrarConPin']>(),
    verificarCodigo: vi.fn<CasosSesion['verificarCodigo']>(),
    activarSegundoFactor: vi.fn<CasosSesion['activarSegundoFactor']>(),
    recuperar: vi.fn<CasosSesion['recuperar']>().mockResolvedValue(fallo({ tipo: 'terminada' })),
    renovar: vi.fn<CasosSesion['renovar']>().mockResolvedValue(exito(VENCE)),
    salir: vi.fn<CasosSesion['salir']>().mockResolvedValue(exito(undefined)),
    perfil: vi.fn<CasosSesion['perfil']>().mockResolvedValue(exito(PERFIL)),
    abandonar: vi.fn<CasosSesion['abandonar']>(),
    olvidar: vi.fn<CasosSesion['olvidar']>(),
    ...cambios,
  };
}

function Encabezado({ alSalir }: { readonly alSalir: () => void }) {
  const salida = useSalida({ alSalir });
  return (
    <>
      <MenuCuenta
        salida={salida}
        enlaceEntrar={<a href="/entrar">Entrar</a>}
        enlaceCuenta={(perfil) => <span>{perfil.nombre}</span>}
      />
      <AvisoSalida salida={salida} />
    </>
  );
}

function renderizar(casos: CasosSesion, correoInicial = '', retoHumano: RetoHumano | null = null) {
  const alEntrar = vi.fn();
  const alSalir = vi.fn();
  const vista = render(
    <QueryClientProvider client={new QueryClient()}>
      <ProveedorSesion dependencias={{ casos, retoHumano, pestanas: PESTANAS }}>
        <header>
          <Encabezado alSalir={alSalir} />
        </header>
        <main>
          <PaginaEntrar
            identificadorInicial={correoInicial}
            alEntrar={alEntrar}
            pie={<a href="/r">Regístralo</a>}
          />
        </main>
      </ProveedorSesion>
    </QueryClientProvider>,
  );
  return { usuario: userEvent.setup(), alEntrar, alSalir, ...vista };
}

const correo = () => screen.getByRole('textbox', { name: /Correo o usuario/ });
const contrasena = () => screen.getByLabelText(/^Contraseña/);
const botonEntrar = () => screen.getByRole('button', { name: 'Entrar' });

describe('PaginaEntrar', () => {
  it('enfoca el correo; vacío no llama a la API y marca ambos campos', async () => {
    const casos = casosFalsos();
    const { usuario } = renderizar(casos);
    expect(correo()).toHaveFocus();
    await usuario.click(botonEntrar());
    expect(casos.entrar).not.toHaveBeenCalled();
    expect(screen.getByText('Escribe tu correo o tu usuario')).toBeInTheDocument();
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
      identificador: 'ana@hotel.co',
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
      'El usuario o la contraseña no coinciden',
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

  it('cuando la API pide el reto lo muestra y, al resolverlo, entra solo con su token', async () => {
    const montajes: EventosReto[] = [];
    const reto: RetoHumano = {
      montar: (_c, { accion }, eventos) => {
        expect(accion).toBe('sesion');
        montajes.push(eventos);
        return () => undefined;
      },
    };
    const entrar = vi
      .fn<CasosSesion['entrar']>()
      .mockResolvedValueOnce(fallo({ tipo: 'verificacion' }))
      .mockResolvedValue(exito({ tipo: 'abierta', sesion: { perfil: PERFIL, venceEn: VENCE } }));
    const { usuario, alEntrar } = renderizar(casosFalsos({ entrar }), 'ana@hotel.co', reto);
    expect(montajes).toHaveLength(0);
    await usuario.type(contrasena(), 'una frase segura');
    await usuario.click(botonEntrar());
    expect(await screen.findByText(/Hubo muchos intentos con esta cuenta/)).toBeInTheDocument();
    expect(montajes).toHaveLength(1);
    expect(screen.getByText(/Entrarás en cuanto termine/)).toBeInTheDocument();
    act(() => {
      montajes.at(-1)?.alResolver('token-1');
    });
    await waitFor(() => {
      expect(alEntrar).toHaveBeenCalled();
    });
    expect(entrar).toHaveBeenLastCalledWith({
      identificador: 'ana@hotel.co',
      contrasena: 'una frase segura',
      verificacionHumana: 'token-1',
    });
  });
});
