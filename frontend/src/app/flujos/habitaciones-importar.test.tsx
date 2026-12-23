import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import axe from 'axe-core';
import { describe, expect, it, vi } from 'vitest';

import { renderizarApp } from './app-falsa';
import { CENTRO, sedeViva } from './datos-habitaciones';
import {
  abrir,
  cuerpos,
  DOS,
  ENVIAR,
  excel,
  ID,
  LISTA,
  RUTA,
  sedeConCarga,
  subir,
} from './datos-importar';

const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const boton = (name: string) => screen.findByRole('button', { name });

describe('Subir habitaciones desde Excel (#78)', () => {
  it('desde una sede vacía: elige, revisa, crea y ve el resultado', async () => {
    const { de, enrutador } = renderizarApp(
      '/habitaciones',
      sedeConCarga(() => LISTA, { ...CENTRO, habitaciones: [] }),
    );
    await userEvent.click(await screen.findByRole('link', { name: 'Subir desde Excel' }));
    expect(await screen.findByText('Tus tipos: Matrimonial.')).toBeInTheDocument();
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
    await subir(excel(...DOS));
    expect(await screen.findByText('Todo listo para crear 2 habitaciones')).toBeInTheDocument();
    const piso = screen.getByRole('list', { name: 'Por piso' });
    expect(within(piso).getByText('Piso 2 · 2 habitaciones')).toBeInTheDocument();
    expect(within(piso).getByText('Piso nuevo')).toBeInTheDocument();
    expect(within(piso).getByText('Matrimonial: 201, 202')).toBeInTheDocument();
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
    await userEvent.click(await boton('Crear 2 habitaciones'));
    expect(
      await screen.findByRole('heading', { name: 'Listo. Creaste 2 habitaciones' }),
    ).toBeInTheDocument();
    expect(cuerpos(de(ENVIAR))[0]?.filas).toEqual([
      { numero: '201', piso: 'Piso 2', tipo: 'Matrimonial' },
      { numero: '202', piso: 'Piso 2', tipo: 'Matrimonial' },
    ]);
    expect(enrutador.state.location.search).toEqual({ importacion: ID });
    // Al terminar, las demás pantallas vuelven a pedir las habitaciones.
    await waitFor(() => {
      expect(de('GET /api/v1/habitaciones').length).toBeGreaterThan(1);
    });
    expect(screen.getByRole('link', { name: 'Ver las habitaciones' })).toBeInTheDocument();
  });

  it('descarga la plantilla con los tipos de la sede', async () => {
    const crear = vi.fn<(archivo: Blob) => string>(() => 'blob:x');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crear, revokeObjectURL: vi.fn() }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderizarApp(
      RUTA,
      sedeConCarga(() => LISTA),
    );
    await userEvent.click(await boton('Descargar plantilla'));
    expect(await screen.findByText(/^Descargada\./)).toBeInTheDocument();
    const archivo = crear.mock.calls[0]?.[0];
    expect(abrir(new Uint8Array((await archivo?.arrayBuffer()) ?? []))).toContain('Matrimonial');
  });

  it('un tipo que falta se crea ahí mismo y las filas quedan listas', async () => {
    renderizarApp(
      RUTA,
      sedeConCarga(() => LISTA),
    );
    await subir(excel(['101', '', ''], ['301', '', 'Suite'], ['302', '', 'suite']));
    expect(await screen.findByText('Falta crear un tipo de habitación')).toBeInTheDocument();
    expect(screen.getByText('Está en las filas 3 y 4.')).toBeInTheDocument();
    expect(screen.getByText('Tus tipos: Matrimonial.')).toBeInTheDocument();
    expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
    await userEvent.click(await boton('Crear el tipo Suite'));
    expect(await screen.findByRole('textbox', { name: /Nombre/ })).toHaveValue('Suite');
    // Volver sin crearlo no pierde el archivo.
    await userEvent.click(await boton('Volver al archivo'));
    await userEvent.click(await boton('Crear el tipo Suite'));
    await userEvent.click(await screen.findByRole('button', { name: /Matrimonial/ }));
    expect(screen.getByRole('textbox', { name: /Nombre/ })).toHaveValue('Suite');
    // Con algo escrito, volver pregunta antes de perderlo.
    const pregunta = vi.spyOn(window, 'confirm').mockReturnValue(false);
    await userEvent.click(await boton('Volver al archivo'));
    expect(pregunta).toHaveBeenCalledOnce();
    await userEvent.click(await boton('Crear tipo'));
    expect(await screen.findByText('Todo listo para crear 2 habitaciones')).toBeInTheDocument();
    expect(screen.getByText('La 101 ya existe y no se toca.')).toBeInTheDocument();
  });

  it('muestra las filas por corregir y recibe el archivo corregido', async () => {
    renderizarApp(
      RUTA,
      sedeConCarga(() => LISTA),
    );
    await subir(excel(...Array.from({ length: 23 }, () => ['', '', 'Matrimonial'])));
    expect(await screen.findByText('Hay 23 filas por corregir')).toBeInTheDocument();
    expect(screen.getAllByText('falta el número.', { exact: false })).toHaveLength(20);
    await userEvent.click(await boton('Ver los demás (3)'));
    expect(screen.getAllByText('falta el número.', { exact: false })).toHaveLength(23);
    await subir(excel(...DOS), 'Elegir el archivo corregido');
    expect(await screen.findByText('Todo listo para crear 2 habitaciones')).toBeInTheDocument();
  });

  it('si el segundo archivo no se puede abrir, sigue con el primero', async () => {
    renderizarApp(
      RUTA,
      sedeConCarga(() => LISTA),
    );
    await subir(excel(...DOS, ['101', '', '']));
    await subir(new File(['x'], 'otra.xlsx'), 'Elegir otro archivo');
    expect(await screen.findByText('Este archivo no es de Excel (.xlsx)')).toBeInTheDocument();
    expect(screen.getByText('Seguimos con la lista que ya habías subido.')).toBeInTheDocument();
    expect(screen.queryByText(/^Todo listo/)).not.toBeInTheDocument();
    expect(screen.getByText('La 101 ya existe y no se toca.')).toBeInTheDocument();
    expect(await boton('Crear 2 habitaciones')).toBeEnabled();
  });

  it('dice por qué no pudo leer el archivo o que ya está todo', async () => {
    renderizarApp(
      RUTA,
      sedeConCarga(() => LISTA),
    );
    await subir(new File(['Número;Tipo'], 'lista.xlsx'));
    expect(await screen.findByText('Este archivo no es de Excel (.xlsx)')).toBeInTheDocument();
    await subir(excel());
    expect(await screen.findByText('El archivo no tiene habitaciones')).toBeInTheDocument();
    await subir(excel(['101', '', 'Matrimonial']));
    expect(await screen.findByText('Ya tienes todas estas habitaciones')).toBeInTheDocument();
  });

  it('sin tipos, primero describe uno', async () => {
    renderizarApp(RUTA, sedeViva());
    expect(
      await screen.findByRole('heading', { name: '¿Cómo es la habitación?' }),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Matrimonial/ }));
    await userEvent.click(await boton('Guardar y seguir'));
    expect(await screen.findByText('Tus tipos: Matrimonial.')).toBeInTheDocument();
    await userEvent.click(await boton('Crear otro tipo'));
    expect(await boton('Volver al archivo')).toBeInTheDocument();
  });
});
