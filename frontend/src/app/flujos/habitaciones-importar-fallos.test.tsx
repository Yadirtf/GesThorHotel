import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { CENTRO } from './datos-habitaciones';
import {
  cuerpos,
  DOS,
  ENVIAR,
  excel,
  ID,
  importacion,
  LISTA,
  RUTA,
  sedeConCarga,
  subir,
  ULTIMA,
  VER,
} from './datos-importar';

const boton = (name: string) => screen.findByRole('button', { name });

describe('Cuando algo falla al crear desde Excel', () => {
  it('sin internet conserva el archivo, y al reintentar envía el mismo id', async () => {
    let caida = true;
    const { de } = renderizarApp(RUTA, {
      ...sedeConCarga(() => LISTA),
      [ENVIAR]: () => (caida ? fallo({ tipo: 'red' }) : exito(importacion())),
    });
    await subir(excel(...DOS));
    await userEvent.click(await boton('Crear 2 habitaciones'));
    expect(await screen.findByText('No hay conexión')).toBeInTheDocument();
    caida = false;
    await userEvent.click(await boton('Crear 2 habitaciones'));
    expect(await screen.findByText(/^Listo\./)).toBeInTheDocument();
    const [primero, segundo] = cuerpos(de(ENVIAR));
    expect(segundo?.importacionId).toBe(primero?.importacionId);
  });

  it('si la lista falla, dice por qué y se revisa de nuevo con otro id', async () => {
    let estado: object = {
      estado: 'fallida',
      fallos: [
        {
          fila: 0,
          campo: 'tipo',
          codigo: 'importacion.tipo_desconocido',
          valor: 'Matrimonial',
          mensaje: 'Ese tipo de habitación no existe en esta sede',
        },
      ],
    };
    const { de } = renderizarApp(
      RUTA,
      sedeConCarga(() => estado),
    );
    await subir(excel(...DOS));
    await userEvent.click(await boton('Crear 2 habitaciones'));
    expect(
      await screen.findByText('«Matrimonial»: Ese tipo de habitación no existe en esta sede.'),
    ).toBeInTheDocument();
    estado = LISTA;
    await userEvent.click(await boton('Revisar de nuevo'));
    await userEvent.click(await boton('Crear 2 habitaciones'));
    expect(await screen.findByText(/^Listo\./)).toBeInTheDocument();
    const [primero, segundo] = cuerpos(de(ENVIAR));
    expect(segundo?.importacionId).not.toBe(primero?.importacionId);
  });

  it('si otra persona sube una lista, lleva a verla', async () => {
    renderizarApp(RUTA, {
      ...sedeConCarga(() => ({})),
      [ENVIAR]: () => error(409, 'importacion.en_curso'),
      [ULTIMA]: () => exito({ importacion: importacion() }),
    });
    await subir(excel(...DOS));
    await userEvent.click(await boton('Crear 2 habitaciones'));
    await userEvent.click(await boton('Ver cómo va'));
    expect(
      await screen.findByRole('heading', { name: 'Estamos creando 2 habitaciones' }),
    ).toBeInTheDocument();
  });

  it('explica las filas que la API no aceptó', async () => {
    renderizarApp(RUTA, {
      ...sedeConCarga(() => ({})),
      [ENVIAR]: () =>
        fallo({
          tipo: 'respuesta',
          estado: 400,
          cuerpo: {
            estado: 400,
            mensaje: 'x',
            codigo: 'importacion.filas_invalidas',
            campos: { 'filas.1.tipo': 'Ese tipo no existe', filas: 'Una sede puede tener 500' },
          },
        }),
    });
    await subir(excel(...DOS));
    await userEvent.click(await boton('Crear 2 habitaciones'));
    expect(await screen.findByText('202: Ese tipo no existe.')).toBeInTheDocument();
    expect(screen.getByText('Toda la lista: Una sede puede tener 500.')).toBeInTheDocument();
  });

  it.each([
    [{ demorada: true }, 'Está tardando más de lo normal'],
    [{}, 'Creándolas…'],
    [{ estado: 'lista', creadas: 0 }, 'Ya tenías todas estas habitaciones'],
    [{ estado: 'lista', creadas: 1 }, '1 ya existía y no se tocó.'],
  ])('al abrir el enlace de una lista %j cuenta cómo va', async (estado, texto) => {
    renderizarApp(
      `${RUTA}?importacion=${ID}`,
      sedeConCarga(() => estado),
    );
    expect(await screen.findByText(texto)).toBeInTheDocument();
  });

  it('una lista que no es de la sede ofrece empezar otra', async () => {
    renderizarApp(`${RUTA}?importacion=${ID}`, {
      ...sedeConCarga(() => ({})),
      [VER]: () => error(404, 'importacion.no_encontrada'),
    });
    await userEvent.click(await boton('Elegir archivo'));
    expect(await screen.findByLabelText('Elegir archivo')).toBeInTheDocument();
  });

  it('en Habitaciones avisa que hay una en camino, sin pedir agregarlas, y cuenta cuando termina', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let estado: object = {};
    renderizarApp('/habitaciones', {
      ...sedeConCarga(() => estado, { ...CENTRO, habitaciones: [] }),
      [ULTIMA]: () => exito({ importacion: importacion(estado) }),
    });
    expect(await screen.findByText('Estamos creando 2 habitaciones')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver cómo va' })).toBeInTheDocument();
    expect(screen.queryByText(/faltan las habitaciones/)).not.toBeInTheDocument();
    estado = LISTA;
    await act(() => vi.advanceTimersByTimeAsync(3_000));
    expect(await screen.findByText('Listo. Creaste 2 habitaciones')).toBeInTheDocument();
    expect(screen.queryByText('Estamos creando 2 habitaciones')).not.toBeInTheDocument();
    vi.useRealTimers();
  });
});
