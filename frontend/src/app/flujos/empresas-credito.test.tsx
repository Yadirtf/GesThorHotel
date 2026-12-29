import axe from 'axe-core';
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderizarApp } from './app-falsa';
import { conCompanias, UNA, VIAJES } from './datos-companias';

const RUTA = `/empresas/${VIAJES.companiaId}`;
const campo = (name: string) => screen.getByLabelText(name);
const boton = (name: string) => screen.getByRole('button', { name });
const abrir = () => screen.findByLabelText('Razón social');
const SIN_CONTRASTE = { rules: { 'color-contrast': { enabled: false } } };
const sinHallazgos = async () => {
  expect((await axe.run(document.body, SIN_CONTRASTE)).violations).toEqual([]);
};

describe('A quién se le fía lo decide el dueño (#101)', () => {
  it('el administrador la edita, pero el crédito solo lo ve: lo pone el dueño', async () => {
    const { de } = renderizarApp(RUTA, conCompanias([VIAJES], ['companias.gestionar']));
    await abrir();
    expect(screen.getByText('El plazo y el tope los pone el dueño.')).toBeInTheDocument();
    expect(screen.getByText(/^Crédito a 30 días · Tope/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'No, paga al salir' })).not.toBeInTheDocument();
    await sinHallazgos();
    await userEvent.type(campo('Razón social'), ' Ltda');
    await userEvent.click(boton('Guardar cambios'));
    await screen.findByText(/^Guardaste los datos de/);
    expect(de(`PATCH ${UNA}`)[0]?.cuerpo).toEqual({
      version: 1,
      razonSocial: 'Viajes del Putumayo S.A.S. Ltda',
    });
    cleanup();
    renderizarApp('/empresas/nueva', conCompanias([], ['companias.gestionar']));
    await abrir();
    expect(screen.getByText('Paga al salir')).toBeInTheDocument();
  });
});
