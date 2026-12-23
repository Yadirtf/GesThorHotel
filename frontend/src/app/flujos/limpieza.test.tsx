import axe from 'axe-core';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { CAMBIAR, hotelVivo, idDe, PISO_2, TABLERO } from './datos-limpieza';

/** jsdom no calcula estilos: el contraste se prueba aparte. */
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const ficha = (nombre: string) => screen.findByRole('button', { name: nombre });
/** Lo que acaba de aparecer ignora los primeros instantes: un toque de más no debe hacer nada. */
const lista = () => new Promise((listo) => setTimeout(listo, 420));

async function marcar(nombre: string, accion: string) {
  await userEvent.click(await ficha(nombre));
  await lista();
  await userEvent.click(screen.getByRole('button', { name: accion }));
}
function abrir(ruta = '/limpieza', ...hotel: Parameters<typeof hotelVivo>) {
  const { estados, manejadores } = hotelVivo(...hotel);
  return { estados, ...renderizarApp(ruta, manejadores) };
}

describe('Estado de las habitaciones (#81)', () => {
  it('se ven por piso con su resumen, y con dos toques queda limpia', async () => {
    const { de } = abrir();
    expect(await screen.findByRole('heading', { name: 'Piso 2 · 1 sucia de 3' })).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Sucias 2' })).toBeInTheDocument();
    expect(screen.getByText('Al día. Se actualiza solo.')).toBeInTheDocument();
    const { violations } = await axe.run(document.body, SIN_CONTRASTE);
    expect(violations).toEqual([]);
    await marcar('204, Sucia', 'Ya está limpia');
    expect(await screen.findByText('La 204 quedó limpia')).toBeInTheDocument();
    expect(de(CAMBIAR)[0]).toMatchObject({
      cuerpo: { estado: 'limpia', estadoVisto: 'sucia' },
      parametros: { habitacionId: idDe('204') },
    });
    expect(await ficha('204, Limpia')).toHaveFocus();
    expect(screen.getByRole('heading', { name: 'Piso 2 · ninguna sucia' })).toBeInTheDocument();
  });

  it('se deshace, y el foco vuelve a la habitación', async () => {
    abrir();
    await marcar('204, Sucia', 'Ya está limpia');
    const deshacer = await screen.findByRole('button', { name: 'Deshacer' });
    // El segundo toque de un doble toque cae aquí: no debe deshacer.
    await userEvent.click(deshacer);
    expect(screen.getByText('La 204 quedó limpia')).toBeInTheDocument();
    await lista();
    await userEvent.click(deshacer);
    expect(await screen.findByText('La 204 volvió a estar sucia')).toBeInTheDocument();
    expect(await ficha('204, Sucia')).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();
    await lista();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar el aviso' }));
    expect(screen.queryByText('La 204 volvió a estar sucia')).not.toBeInTheDocument();
    expect(await ficha('204, Sucia')).toHaveFocus();
  });

  it('un segundo toque apurado no marca nada', async () => {
    const { de } = abrir();
    await userEvent.click(await ficha('204, Sucia'));
    await userEvent.click(screen.getByRole('button', { name: 'Ya está limpia' }));
    expect(de(CAMBIAR)).toHaveLength(0);
    expect(screen.getByRole('dialog', { name: 'Habitación 204' })).toBeVisible();
  });

  it('recepción no inspecciona ni deshace lo inspeccionado', async () => {
    abrir('/limpieza', {}, ['estados.gestionar', 'estados.limpiar']);
    await userEvent.click(await ficha('102, Limpia'));
    expect(screen.queryByRole('button', { name: 'Ya la inspeccioné' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await marcar('201, Inspeccionada', 'Marcar como sucia');
    expect(await screen.findByText('La 201 quedó sucia')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument();
  });

  it('fuera de servicio dice qué pasa con la venta', async () => {
    abrir();
    await userEvent.click(await ficha('205, Fuera de servicio'));
    expect(screen.getByText(/Hoy no se vende\. Desde mañana/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ya se puede usar' })).toBeInTheDocument();
  });

  it('con filtro, la que se marca sigue en su lugar hasta filtrar de nuevo', async () => {
    const { enrutador } = abrir(`/limpieza?estado=sucia&piso=${PISO_2}`);
    await marcar('204, Sucia', 'Ya está limpia');
    expect(await ficha('204, Limpia')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Limpias 1' }));
    await userEvent.click(await screen.findByRole('radio', { name: 'Sucias 0' }));
    expect(await screen.findByText('En Piso 2, por ahora.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^204/ })).not.toBeInTheDocument();
    expect(enrutador.state.location.search).toEqual({ estado: 'sucia', piso: PISO_2 });
  });

  it('un filtro sin nada lo dice, y lo que no se entiende de la dirección se ignora', async () => {
    const { estados } = abrir('/limpieza?estado=sucia&piso=x');
    estados['101'] = 'limpia';
    estados['204'] = 'limpia';
    expect(await screen.findByText('No hay habitaciones sucias')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ver todas' }));
    expect(await ficha('101, Limpia')).toBeInTheDocument();
  });
});

describe('Cuando algo no sale (#81)', () => {
  it('sin red no se da por guardado: queda a la vista y se reintenta todo junto', async () => {
    let hayRed = false;
    const vivo = hotelVivo();
    const { enrutador } = renderizarApp('/limpieza', {
      ...vivo.manejadores,
      [CAMBIAR]: (...a) =>
        hayRed
          ? (vivo.manejadores[CAMBIAR]?.(...a) ?? fallo({ tipo: 'red' }))
          : fallo({ tipo: 'red' }),
    });
    await marcar('204, Sucia', 'Ya está limpia');
    expect(await screen.findByText('No se guardó el cambio de la 204')).toBeInTheDocument();
    expect(await ficha('204, Sucia, cambio sin guardar')).toBeInTheDocument();
    await marcar('101, Sucia', 'Ya está limpia');
    expect(await screen.findByText('No se guardaron 2 cambios: 204 y 101')).toBeInTheDocument();
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    act(() => {
      void enrutador.navigate({ to: '/' });
    });
    await waitFor(() => {
      expect(confirmar).toHaveBeenCalledOnce();
    });
    expect(enrutador.state.location.pathname).toBe('/limpieza');
    confirmar.mockRestore();
    hayRed = true;
    await lista();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar todos' }));
    expect(await ficha('204, Limpia')).toHaveFocus();
    expect(await ficha('101, Limpia')).toBeInTheDocument();
  });

  it('si otra persona la cambió primero, dice cómo quedó', async () => {
    const { estados } = abrir();
    await userEvent.click(await ficha('204, Sucia'));
    await lista();
    estados['204'] = 'fuera-de-servicio';
    await userEvent.click(screen.getByRole('button', { name: 'Ya está limpia' }));
    expect(
      await screen.findByText(
        'Otra persona cambió la 204 primero: está fuera de servicio. Tu cambio no se guardó.',
      ),
    ).toBeInTheDocument();
    expect(await ficha('204, Fuera de servicio')).toBeInTheDocument();
  });

  it('si cambia con la hoja abierta, avisa antes de dejar elegir', async () => {
    const { estados } = abrir();
    await userEvent.click(await ficha('204, Sucia'));
    estados['204'] = 'limpia';
    window.dispatchEvent(new Event('visibilitychange'));
    const hoja = screen.getByRole('dialog');
    expect(
      await within(hoja).findByText('Otra persona la cambió: ahora está limpia.'),
    ).toBeVisible();
    await userEvent.click(within(hoja).getByRole('button', { name: 'Ver opciones' }));
    expect(within(hoja).getByRole('button', { name: 'Ya la inspeccioné' })).toBeInTheDocument();
  });

  it('una que ya no está en el inventario desaparece y se explica', async () => {
    const { estados } = abrir();
    await userEvent.click(await ficha('204, Sucia'));
    await lista();
    Reflect.deleteProperty(estados, '204');
    await userEvent.click(screen.getByRole('button', { name: 'Ya está limpia' }));
    expect(await screen.findByText('La 204 ya no está en el inventario.')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^204/ })).not.toBeInTheDocument();
    });
  });

  it('si no carga lo dice; si se corta después, sigue a la vista con su hora', async () => {
    let hayRed = false;
    const vivo = hotelVivo();
    renderizarApp('/limpieza', {
      ...vivo.manejadores,
      [TABLERO]: (...a) =>
        hayRed
          ? (vivo.manejadores[TABLERO]?.(...a) ?? fallo({ tipo: 'red' }))
          : fallo({ tipo: 'red' }),
    });
    expect(await screen.findByText('No pudimos cargar las habitaciones')).toBeInTheDocument();
    hayRed = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await ficha('204, Sucia')).toBeInTheDocument();
    hayRed = false;
    window.dispatchEvent(new Event('visibilitychange'));
    expect(await screen.findByText(/^Sin conexión\. Ves lo de las? \d/)).toBeInTheDocument();
    expect(await ficha('204, Sucia')).toBeInTheDocument();
    hayRed = true;
    await userEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    expect(await screen.findByText('Al día. Se actualiza solo.')).toBeInTheDocument();
  });

  it('sin habitaciones invita a agregarlas solo a quien puede', async () => {
    const VACIO = { [TABLERO]: () => exito({ pisos: [], habitaciones: [] }) };
    abrir('/limpieza', VACIO);
    expect(await screen.findByText(/Las agrega el administrador/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Agregar habitaciones' })).not.toBeInTheDocument();
  });

  it('sin permiso lo explica y no pregunta por el tablero', async () => {
    const { de } = abrir('/limpieza', {}, ['equipo.ver']);
    expect(await screen.findByText('La limpieza la lleva el ama de llaves')).toBeInTheDocument();
    expect(de(TABLERO)).toHaveLength(0);
  });
});
