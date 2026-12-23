import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { exito } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import { DOBLE } from './datos-habitaciones';
import { conTarifas, FAMILIAR, FIN_DE_ANO, finDeAno, PASADA, TARIFAS } from './datos-tarifas';

const TEMPORADA = '/api/v1/temporadas/{temporadaId}';
const CREAR = 'POST /api/v1/temporadas';
const nombre = () => screen.findByRole('textbox', { name: 'Nombre' });
const poner = (etiqueta: string, valor: string) => {
  fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
};
const boton = (texto: string) => screen.getByRole('button', { name: texto });

describe('Temporadas', () => {
  it('sin llenar marca todo; al llenarla repite las noches en palabras y la crea', async () => {
    const { de } = renderizarApp('/tarifas/temporadas/nueva', {
      ...conTarifas(),
      [CREAR]: (cuerpo) => exito(cuerpo),
    });
    const usuario = userEvent.setup();
    await nombre();
    await usuario.click(boton('Crear temporada'));
    for (const falta of [
      'Escribe el nombre, por ejemplo Fin de año.',
      'Elige la primera noche.',
      'Elige la última noche.',
      'Pon al menos un precio o elige una estancia mínima.',
    ]) {
      expect(screen.getByText(falta)).toBeInTheDocument();
    }
    await usuario.type(await nombre(), 'Puente  de Reyes');
    poner('Primera noche', '2028-01-07');
    poner('Última noche', '2028-01-09');
    expect(
      screen.getByText(
        /^3 noches: del viernes 7 de enero al domingo 9 de enero de 2028\. El lunes 10 de enero ya no es de la temporada\.$/,
      ),
    ).toBeInTheDocument();
    await usuario.type(screen.getByRole('textbox', { name: 'Familiar' }), '260000');
    await usuario.click(boton('Crear temporada'));
    expect(await screen.findByText('Creaste la temporada Puente de Reyes')).toBeInTheDocument();
    expect(de(CREAR)[0]?.cuerpo).toEqual({
      temporadaId: expect.any(String) as string,
      nombre: 'Puente de Reyes',
      desde: '2028-01-07',
      hasta: '2028-01-09',
      estanciaMinima: null,
      precios: [{ tipoId: FAMILIAR, precio: '260000.00' }],
    });
  });

  it('las fechas que no sirven dicen cómo corregirlas', async () => {
    const { de } = renderizarApp(
      '/tarifas/temporadas/nueva',
      conTarifas({
        ...TARIFAS,
        temporadas: [
          finDeAno,
          { ...finDeAno, temporadaId: PASADA, desde: '2027-03-20', hasta: '2027-03-28' },
        ],
      }),
    );
    const usuario = userEvent.setup();
    await usuario.type(await nombre(), 'Otra');
    await usuario.type(screen.getByRole('textbox', { name: 'Familiar' }), '260000');
    for (const [desde, hasta, mensaje] of [
      ['2027-02-10', '2027-02-01', 'La última noche no puede ser antes de la primera.'],
      ['2027-02-10', '2028-12-01', /^Son 661 noches: una temporada dura máximo un año/],
      ['2026-02-10', '2026-02-12', 'Esas fechas ya pasaron. Revisa el año.'],
      ['2027-01-15', '2027-01-20', /Se cruza con Fin de año .* Empieza desde el 16 de enero/],
      ['2027-03-01', '2027-04-30', /Se cruza con Fin de año .* Termina máximo el 19 de marzo/],
      ['2026-12-01', '2027-02-01', /Se cruza con Fin de año .* Empieza desde el 16 de enero/],
    ] as const) {
      poner('Primera noche', desde);
      poner('Última noche', hasta);
      await usuario.click(boton('Crear temporada'));
      expect(await screen.findByText(mensaje)).toBeInTheDocument();
    }
    expect(de(CREAR)).toHaveLength(0);
  });

  it('si se perdió la respuesta al crear, reintentar no choca consigo misma', async () => {
    let guardada: object | null = null;
    const { de } = renderizarApp('/tarifas/temporadas/nueva', {
      ...conTarifas(),
      'GET /api/v1/tarifas': () =>
        exito({ ...TARIFAS, temporadas: [...TARIFAS.temporadas, ...(guardada ? [guardada] : [])] }),
      [CREAR]: (cuerpo) => {
        const primera = guardada === null;
        guardada = cuerpo as object;
        return primera ? error(500) : exito(cuerpo);
      },
    });
    const usuario = userEvent.setup();
    await usuario.type(await nombre(), 'Puente');
    poner('Primera noche', '2027-06-05');
    poner('Última noche', '2027-06-06');
    await usuario.type(screen.getByRole('textbox', { name: 'Familiar' }), '260000');
    await usuario.click(boton('Crear temporada'));
    expect(await screen.findByText('Lo que escribiste sigue aquí.')).toBeInTheDocument();
    await waitFor(() => {
      expect(de('GET /api/v1/tarifas').length).toBeGreaterThan(1);
    });
    await usuario.click(boton('Crear temporada'));
    expect(await screen.findByText('Creaste la temporada Puente')).toBeInTheDocument();
    expect(de(CREAR)[1]?.cuerpo).toEqual(de(CREAR)[0]?.cuerpo);
  });

  it('repite una pasada con sus noches en el próximo año que no haya pasado', async () => {
    renderizarApp('/tarifas', conTarifas());
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByText('Temporadas pasadas (1)'));
    await usuario.click(screen.getByRole('link', { name: 'Repetir la temporada Semana Santa' }));
    expect(await nombre()).toHaveValue('Semana Santa');
    expect(screen.getByLabelText('Primera noche')).toHaveValue('2027-03-29');
    expect(screen.getByRole('textbox', { name: 'Matrimonial' })).toHaveValue('150.000');
    expect(screen.getByLabelText('Estancia mínima')).toHaveValue('3');
  });

  it('edita solo lo que cambió: vaciar un precio lo devuelve al normal', async () => {
    const { de } = renderizarApp(`/tarifas/temporadas/${FIN_DE_ANO}`, {
      ...conTarifas(),
      [`PATCH ${TEMPORADA}`]: () => exito(finDeAno),
    });
    const usuario = userEvent.setup();
    await nombre();
    poner('Última noche', '2027-01-10');
    await usuario.clear(screen.getByRole('textbox', { name: 'Matrimonial' }));
    await usuario.type(screen.getByRole('textbox', { name: 'Familiar' }), '300000');
    await usuario.click(boton('Guardar cambios'));
    expect(await screen.findByText('Guardaste la temporada Fin de año')).toBeInTheDocument();
    expect(de(`PATCH ${TEMPORADA}`)[0]).toMatchObject({
      parametros: { temporadaId: FIN_DE_ANO },
      cuerpo: {
        hasta: '2027-01-10',
        precios: [
          { tipoId: DOBLE, precio: null },
          { tipoId: FAMILIAR, precio: '300000.00' },
        ],
      },
    });
  });

  it('una que ya pasó se puede renombrar sin tocar sus fechas', async () => {
    const { de } = renderizarApp(`/tarifas/temporadas/${PASADA}`, {
      ...conTarifas(),
      [`PATCH ${TEMPORADA}`]: () => error(404, 'temporada.no_encontrada'),
    });
    const usuario = userEvent.setup();
    await usuario.type(await nombre(), ' 2025');
    await usuario.click(boton('Guardar cambios'));
    expect(await screen.findByText('Esa temporada ya no existe')).toBeInTheDocument();
    expect(de(`PATCH ${TEMPORADA}`)[0]?.cuerpo).toEqual({ nombre: 'Semana Santa 2025' });
  });

  it('elimina con confirmación; una que no está lo dice', async () => {
    let temporadas = TARIFAS.temporadas;
    const { enrutador } = renderizarApp(`/tarifas/temporadas/${FIN_DE_ANO}`, {
      ...conTarifas(),
      'GET /api/v1/tarifas': () => exito({ ...TARIFAS, temporadas }),
      [`DELETE ${TEMPORADA}`]: () => {
        temporadas = [];
        return exito(undefined);
      },
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: 'Eliminar temporada' }));
    const dialogo = screen.getByRole('dialog', { name: '¿Eliminar la temporada Fin de año?' });
    await usuario.click(within(dialogo).getByRole('button', { name: 'Eliminar temporada' }));
    expect(await screen.findByText('Eliminaste la temporada Fin de año')).toBeInTheDocument();
    expect(screen.getByText(/se cobra el precio normal\./)).toBeInTheDocument();
    await enrutador.navigate({ to: `/tarifas/temporadas/${FIN_DE_ANO}` as '/tarifas' });
    await waitFor(() => {
      expect(screen.getByText('Esa temporada no existe en esta sede')).toBeInTheDocument();
    });
  });
});
