import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { accesoHabitaciones, DOBLE, VACIO } from './datos-habitaciones';
import { conTarifas, FAMILIAR, SIN_TARIFAS, TARIFAS } from './datos-tarifas';

const GUARDAR = 'PATCH /api/v1/tarifas';
const campo = (nombre: string) => screen.findByRole('textbox', { name: nombre });
const guardar = () => screen.getByRole('button', { name: 'Guardar precios' });

describe('Tarifas', () => {
  it('muestra lo que vale esta noche, con la temporada que rige', async () => {
    renderizarApp('/tarifas', conTarifas());
    expect(
      await screen.findByText('Hoy, martes 22 de diciembre, rige la temporada Fin de año.'),
    ).toBeInTheDocument();
    const precios = screen.getByRole('region', { name: 'Precio de esta noche' });
    const [matrimonial, familiar] = within(precios).getAllByRole('listitem');
    expect(matrimonial).toHaveTextContent(/Matrimonial\$\s180\.000Normal: \$\s120\.000/);
    expect(familiar).toHaveTextContent(/^Familiar\$\s210\.000$/);
    const lista = screen.getByRole('list', { name: 'Temporadas' });
    expect(lista).toHaveTextContent('Rige hoy');
    expect(lista).toHaveTextContent('Del 15 de diciembre al 15 de enero de 2027 · 32 noches');
  });

  it('desde Inicio, la primera vez pone el precio normal de cada tipo', async () => {
    let tarifas: object = SIN_TARIFAS;
    const { de } = renderizarApp('/', {
      ...conTarifas(),
      'GET /api/v1/tarifas': () => exito(tarifas),
      [GUARDAR]: (cuerpo) => {
        const { precios } = cuerpo as { precios: object[] };
        tarifas = { ...SIN_TARIFAS, base: precios };
        return exito({ base: precios });
      },
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('link', { name: 'Tarifas' }));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pon tus precios en Centro' }),
    ).toBeInTheDocument();
    await usuario.click(screen.getByRole('link', { name: 'Poner precios' }));
    await usuario.type(await campo('Matrimonial'), '120');
    await usuario.click(guardar());
    expect(screen.getByText(/Escribe el precio completo, con los miles/)).toBeInTheDocument();
    const matrimonial = await campo('Matrimonial');
    await waitFor(() => {
      expect(matrimonial).toHaveFocus();
    });
    await usuario.type(await campo('Matrimonial'), '000');
    expect(await campo('Matrimonial')).toHaveValue('120.000');
    await usuario.click(guardar());
    expect(await screen.findByText('Guardaste el precio normal')).toBeInTheDocument();
    expect(de(GUARDAR).map((l) => l.cuerpo)).toEqual([
      { precios: [{ tipoId: DOBLE, precio: '120000.00' }] },
    ]);
    expect(screen.getByText('Sin precio')).toBeInTheDocument();
    expect(screen.getByText('Aún no hay temporadas')).toBeInTheDocument();
  });

  it('un precio normal ya puesto no se puede vaciar; sin cambios no llama a la API', async () => {
    const { de } = renderizarApp('/tarifas/precios', conTarifas());
    const usuario = userEvent.setup();
    await usuario.clear(await campo('Familiar'));
    await usuario.click(guardar());
    expect(screen.getByText(/se cambia, pero no se quita/)).toBeInTheDocument();
    await usuario.type(await campo('Familiar'), '210000');
    await usuario.click(guardar());
    expect(await screen.findByText(/rige la temporada/)).toBeInTheDocument();
    expect(de(GUARDAR)).toHaveLength(0);
  });

  it('marca el precio que rechazó la API en su tipo, y lo demás como aviso', async () => {
    let respuesta = error(409, 'tarifa.algo', 'No se puede ahora');
    renderizarApp('/tarifas/precios', { ...conTarifas(), [GUARDAR]: () => respuesta });
    const usuario = userEvent.setup();
    await usuario.type(await campo('Familiar'), '0');
    await usuario.click(guardar());
    expect(await screen.findByText('No se puede ahora')).toBeInTheDocument();
    respuesta = fallo({
      tipo: 'respuesta',
      estado: 400,
      cuerpo: {
        estado: 400,
        mensaje: 'x',
        codigo: 'tarifa.precio_invalido',
        campos: { 'precios.0.precio': 'Precio raro', otro: 'no se muestra' },
      },
    });
    await usuario.click(guardar());
    await screen.findByText('Precio raro');
    expect(await campo('Familiar')).toHaveAccessibleDescription(/Precio raro/);
    respuesta = fallo({ tipo: 'red', mensaje: 'x' } as never);
    await usuario.click(guardar());
    expect(await screen.findByText('Lo que escribiste sigue aquí.')).toBeInTheDocument();
    expect(await campo('Familiar')).toHaveValue('2.100.000');
  });

  it('pregunta antes de salir con cambios, y no al guardar', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderizarApp('/tarifas/precios', {
      ...conTarifas(),
      [GUARDAR]: () => exito({ base: [{ tipoId: FAMILIAR, precio: '2100000.00' }] }),
    });
    const usuario = userEvent.setup();
    await usuario.type(await campo('Familiar'), '0');
    await usuario.click(within(screen.getByRole('main')).getByRole('link', { name: 'Tarifas' }));
    expect(confirmar).toHaveBeenCalledOnce();
    expect(await campo('Familiar')).toHaveValue('2.100.000');
    await usuario.click(guardar());
    expect(await screen.findByText('Guardaste el precio normal')).toBeInTheDocument();
    expect(confirmar).toHaveBeenCalledOnce();
    confirmar.mockRestore();
  });

  it('sin habitaciones manda a crearlas', async () => {
    renderizarApp('/tarifas', {
      ...conTarifas(SIN_TARIFAS),
      'GET /api/v1/habitaciones': () => exito(VACIO),
    });
    expect(await screen.findByText('Primero crea tus habitaciones')).toBeInTheDocument();
  });

  it('si no llegan precios recientes, el formulario no abre con los viejos', async () => {
    let red = true;
    const { enrutador } = renderizarApp('/tarifas', {
      ...conTarifas(),
      'GET /api/v1/tarifas': () => (red ? exito(TARIFAS) : error(500)),
    });
    await screen.findByText(/rige la temporada/);
    red = false;
    await enrutador.navigate({ to: '/tarifas/precios' });
    expect(await screen.findByText('No pudimos cargar los precios')).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    red = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await campo('Matrimonial')).toHaveValue('120.000');
  });

  it('la lista avisa si los precios que muestra pudieron cambiar', async () => {
    let bien = true;
    const { enrutador } = renderizarApp('/tarifas', {
      ...conTarifas(),
      'GET /api/v1/tarifas': () => (bien ? exito(TARIFAS) : error(500)),
    });
    await screen.findByText(/rige la temporada/);
    await enrutador.navigate({ to: '/' });
    bien = false;
    await enrutador.navigate({ to: '/tarifas' });
    expect(await screen.findByText('No pudimos actualizar los precios')).toBeInTheDocument();
    expect(screen.getByText(/rige la temporada/)).toBeInTheDocument();
    bien = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(screen.queryByText('No pudimos actualizar los precios')).not.toBeInTheDocument();
    });
  });

  it('avisa al salir del campo y deja de marcarlo al corregirlo', async () => {
    renderizarApp('/tarifas/precios', conTarifas());
    const usuario = userEvent.setup();
    const familiar = await campo('Familiar');
    await usuario.clear(familiar);
    await usuario.type(familiar, '21');
    expect(familiar).not.toHaveAttribute('aria-invalid');
    await usuario.tab();
    await waitFor(() => {
      expect(familiar).toHaveAttribute('aria-invalid', 'true');
    });
    await usuario.type(familiar, '0');
    expect(familiar).not.toHaveAttribute('aria-invalid');
  });

  it('sin permiso dice a quién pedirle', async () => {
    const { de } = renderizarApp('/tarifas', {
      ...conTarifas(),
      'GET /api/v1/mi-acceso': () => exito(accesoHabitaciones),
    });
    expect(await screen.findByText('Los precios los define el administrador')).toBeInTheDocument();
    expect(de('GET /api/v1/tarifas')).toHaveLength(0);
  });

  it('si no cargan, lo dice y deja reintentar; una respuesta ilegible no se muestra a medias', async () => {
    let bien = false;
    const ilegible = { ...TARIFAS, base: [{ tipoId: DOBLE, precio: 'mucho' }] };
    renderizarApp('/tarifas', {
      ...conTarifas(),
      'GET /api/v1/tarifas': () => exito(bien ? TARIFAS : ilegible),
    });
    expect(await screen.findByText('No pudimos cargar los precios')).toBeInTheDocument();
    bien = true;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText(/rige la temporada/)).toBeInTheDocument();
  });
});
