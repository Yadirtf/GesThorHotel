import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { renderizarApp } from './app-falsa';
import { CENTRO, DOBLE, matrimonial } from './datos-habitaciones';
import { conTarifas, FAMILIAR, FIN_DE_ANO, finDeAno, TARIFAS } from './datos-tarifas';

const GUARDAR = 'PATCH /api/v1/tarifas';
const campo = (nombre: string) => screen.findByRole('textbox', { name: nombre });
const casilla = (tipo: string) =>
  screen.findByRole('checkbox', { name: `Cambia según las personas, ${tipo}` });
const guardar = () => screen.getByRole('button', { name: 'Guardar precios' });
const filas = (nombre: string) =>
  within(screen.getByRole('list', { name: nombre }))
    .getAllByRole('listitem')
    .map((li) => li.textContent.replace(/\s/g, ' '));

const variable = {
  tipoId: FAMILIAR,
  precio: '210000.00',
  porPersonas: { una: '150000.00', adicional: { incluidas: 2, precio: '40000.00' } },
};
const [baseDoble] = TARIFAS.base;
const conVariable = { ...TARIFAS, base: [baseDoble, variable] };
const app = (tarifas: object = TARIFAS) => ({
  ...conTarifas(tarifas),
  'GET /api/v1/habitaciones': () =>
    exito({
      ...CENTRO,
      tipos: [matrimonial, { ...matrimonial, tipoId: FAMILIAR, nombre: 'Familiar', capacidad: 4 }],
    }),
  [GUARDAR]: () => exito({ base: [] }),
});

describe('Precio según las personas', () => {
  it('configura una sola, incluidas y adicional, y muestra la cuenta hecha', async () => {
    const { de } = renderizarApp('/tarifas/precios', app());
    const usuario = userEvent.setup();
    expect(await casilla('Matrimonial')).not.toBeChecked();
    await usuario.click(await casilla('Familiar'));
    expect(await campo('Familiar, para 2 personas')).toHaveValue('210.000');
    expect(
      screen.getByText('Con los valores completos, aquí verás cuánto se cobra.'),
    ).toBeInTheDocument();
    await usuario.type(await campo('Si entra una sola persona'), '150000');
    await usuario.type(await campo('Por cada persona adicional'), '40000');
    expect(filas('Así se cobra: Familiar')).toEqual([
      '1 persona$ 150.000',
      '2 personas$ 210.000',
      '3 personas$ 250.000',
      '4 personas$ 290.000',
    ]);
    await usuario.click(
      screen.getByRole('button', { name: 'Agregar: Personas que cubre el precio' }),
    );
    expect(filas('Así se cobra: Familiar')).toEqual([
      '1 persona$ 150.000',
      'De 2 a 3 personas$ 210.000',
      '4 personas$ 250.000',
    ]);
    await usuario.click(guardar());
    expect(await screen.findByText('Guardaste el precio normal')).toBeInTheDocument();
    expect(de(GUARDAR)[0]?.cuerpo).toEqual({
      precios: [
        {
          tipoId: FAMILIAR,
          precio: '210000.00',
          porPersonas: { una: '150000.00', adicional: { incluidas: 3, precio: '40000.00' } },
        },
      ],
    });
  });

  it('para dos solo pregunta por una; una sola no paga más que la pareja', async () => {
    const { de } = renderizarApp('/tarifas/precios', app());
    const usuario = userEvent.setup();
    await usuario.click(await casilla('Matrimonial'));
    expect(screen.queryByRole('textbox', { name: 'Por cada persona adicional' })).toBeNull();
    const una = await campo('Si entra una sola persona');
    await usuario.type(una, '130000');
    await usuario.click(guardar());
    expect(una).toHaveAccessibleDescription(/no puede pagar más que 2/);
    await waitFor(() => {
      expect(una).toHaveFocus();
    });
    await usuario.type(await campo('Matrimonial, para 2 personas'), '0');
    expect(una).not.toHaveAttribute('aria-invalid');
    await usuario.click(guardar());
    await screen.findByText('Guardaste el precio normal');
    expect(de(GUARDAR)[0]?.cuerpo).toEqual({
      precios: [
        {
          tipoId: DOBLE,
          precio: '1200000.00',
          porPersonas: { una: '130000.00', adicional: null },
        },
      ],
    });
  });

  it('volver a fijo avisa en cuánto queda, no olvida lo escrito y lo dice a la API', async () => {
    const { de } = renderizarApp('/tarifas/precios', app(conVariable));
    const usuario = userEvent.setup();
    const marca = await casilla('Familiar');
    expect(marca).toBeChecked();
    await usuario.click(marca);
    expect(
      screen.getByText(/^Quedará en \$\s210\.000 sin importar cuántas personas entren\.$/),
    ).toBeInTheDocument();
    await usuario.click(marca);
    expect(await campo('Si entra una sola persona')).toHaveValue('150.000');
    await usuario.click(marca);
    await usuario.click(guardar());
    await screen.findByText('Guardaste el precio normal');
    expect(de(GUARDAR)[0]?.cuerpo).toEqual({
      precios: [{ tipoId: FAMILIAR, precio: '210000.00', porPersonas: null }],
    });
  });

  it('marca en su campo lo que rechace la API', async () => {
    const campos = {
      'precios.0.porPersonas.una': 'Una rara',
      'precios.0.porPersonas.adicional.precio': 'Adicional raro',
      'precios.0.porPersonas.adicional.incluidas': 'Incluidas raras',
      'precios.0.porPersonas': 'Revisa este precio',
    };
    renderizarApp('/tarifas/precios', {
      ...app(conVariable),
      [GUARDAR]: () =>
        fallo({
          tipo: 'respuesta',
          estado: 400,
          cuerpo: { estado: 400, mensaje: 'x', codigo: 'tarifa.x', campos },
        }),
    });
    const usuario = userEvent.setup();
    await usuario.type(await campo('Familiar, para 2 personas'), '0');
    await usuario.click(guardar());
    await screen.findByText('Una rara');
    expect(await campo('Familiar, para 2 personas')).toHaveAccessibleDescription(/Revisa este/);
    expect(await campo('Si entra una sola persona')).toHaveAccessibleDescription(/Una rara/);
    expect(await campo('Por cada persona adicional')).toHaveAccessibleDescription(/Adicional raro/);
    expect(
      screen.getByRole('group', { name: 'Familiar según las personas' }),
    ).toHaveAccessibleDescription('Incluidas raras');
  });

  it('la lista de hoy dice a cuántas cubre el precio y qué cambia', async () => {
    renderizarApp('/tarifas', app(conVariable));
    await screen.findByText(/rige la temporada/);
    const precios = screen.getByRole('region', { name: 'Precio de esta noche' });
    expect(within(precios).getAllByRole('listitem')[1]).toHaveTextContent(
      /^Familiar\$\s210\.000Para 2 personasUna sola persona: \$\s150\.000Cada adicional: \$\s40\.000$/,
    );
  });

  it('una temporada vacía sigue el normal; con precio puede quedar fija', async () => {
    const ruta = 'PATCH /api/v1/temporadas/{temporadaId}';
    const { de } = renderizarApp(`/tarifas/temporadas/${FIN_DE_ANO}`, {
      ...app(conVariable),
      [ruta]: () => exito(finDeAno),
    });
    const usuario = userEvent.setup();
    const principal = await campo('Familiar, para 2 personas');
    expect(principal).toHaveValue('');
    expect(principal).toHaveAccessibleDescription(/^Normal: \$\s210\.000 para 2 personas$/);
    expect(filas('Vacío, sigue el normal: Familiar')).toHaveLength(4);
    await usuario.type(await campo('Si entra una sola persona'), '200000');
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(
      screen.getByText(
        'Escribe el precio para 2 personas o borra los otros valores para seguir el normal.',
      ),
    ).toBeInTheDocument();
    await usuario.type(principal, '300000');
    await usuario.click(await casilla('Familiar'));
    await usuario.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    await waitFor(() => {
      expect(de(ruta)[0]?.cuerpo).toMatchObject({
        precios: [{ tipoId: FAMILIAR, precio: '300000.00', porPersonas: null }],
      });
    });
  });
});
