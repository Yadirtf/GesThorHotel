import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito, fallo } from '@gesthor/dominio';

import { error, renderizarApp } from './app-falsa';
import {
  ABIERTA,
  AUTORIZACION,
  BUSCAR,
  conHuespedes,
  encontrada,
  FICHA,
  luz,
  REGISTRAR,
} from './datos-huespedes';

const guardar = () => screen.getByRole('button', { name: 'Guardar huésped' });

/** Lo que se escribe en recepción, sin la respuesta sobre sus datos. */
async function llenar() {
  const usuario = userEvent.setup();
  await usuario.selectOptions(await screen.findByLabelText('Tipo de documento'), 'cc');
  await usuario.type(screen.getByLabelText('Número de documento'), '1098764321');
  await usuario.type(screen.getByLabelText('Nombres'), 'Luz Marina');
  return usuario;
}

describe('Registrar huésped', () => {
  it('guarda los datos con el texto que se le leyó y cómo autorizó', async () => {
    const { de, enrutador } = renderizarApp('/huespedes/nuevo', {
      ...conHuespedes(),
      [REGISTRAR]: () => exito(luz),
    });
    const usuario = await llenar();
    await usuario.click(screen.getByRole('radio', { name: 'En persona' }));
    expect(screen.getByText(ABIERTA.texto)).toBeInTheDocument();
    await usuario.click(
      screen.getByRole('checkbox', { name: 'Leyó o escuchó el texto y dijo que sí' }),
    );
    await usuario.click(guardar());
    expect(await screen.findByText('Guardamos la ficha')).toBeInTheDocument();
    expect(de(REGISTRAR)[0]?.cuerpo).toMatchObject({
      nombres: 'Luz Marina',
      documento: { tipo: 'cc', numero: '1098764321' },
      autorizacion: { canal: 'presencial', versionTexto: '2026-12-22', responsable: 1 },
    });
    expect(JSON.stringify(enrutador.state.location)).not.toContain('Luz');
  });

  it('sin un sí no se guarda, y cambiar de canal obliga a preguntar otra vez', async () => {
    const { de } = renderizarApp('/huespedes/nuevo', conHuespedes());
    const usuario = await llenar();
    await usuario.click(guardar());
    expect(await screen.findAllByText('Elige cómo te está autorizando.')).not.toHaveLength(0);
    await usuario.click(screen.getByRole('radio', { name: 'En persona' }));
    await usuario.click(screen.getByRole('checkbox'));
    await usuario.click(screen.getByRole('radio', { name: 'Por WhatsApp' }));
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    await usuario.click(guardar());
    const resumen = await screen.findByText('Hay 2 datos por corregir');
    expect(resumen).toBeInTheDocument();
    await usuario.click(
      screen.getByRole('button', { name: /Escribe el celular al que le envías/ }),
    );
    expect(screen.getByLabelText('Celular')).toHaveFocus();
    expect(screen.getByText('Escribe primero su celular.')).toBeInTheDocument();
    expect(de(REGISTRAR)).toHaveLength(0);
  });

  it('por WhatsApp envía solo el texto, sin el nombre ni el documento', async () => {
    renderizarApp('/huespedes/nuevo', conHuespedes());
    const usuario = await llenar();
    await usuario.type(screen.getByLabelText('Celular'), '300 123 4567');
    await usuario.click(screen.getByRole('radio', { name: 'Por WhatsApp' }));
    const enlace = screen.getByRole('link', { name: 'Enviar por WhatsApp' });
    expect(enlace).toHaveAttribute(
      'href',
      `https://wa.me/573001234567?text=${encodeURIComponent(ABIERTA.texto)}`,
    );
  });

  it('si no autoriza no se guarda nada, y se le puede volver a preguntar', async () => {
    const { de } = renderizarApp('/huespedes/nuevo', conHuespedes());
    const usuario = await llenar();
    await usuario.click(screen.getByRole('button', { name: 'No autoriza' }));
    expect(screen.getByText('No guardamos sus datos')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: 'Volver a preguntarle' }));
    expect(screen.getByLabelText('Nombres')).toHaveValue('Luz Marina');
    expect(de(REGISTRAR)).toHaveLength(0);
  });

  it('si el documento ya es de alguien, lleva a su ficha', async () => {
    renderizarApp('/huespedes/nuevo', {
      ...conHuespedes(),
      [REGISTRAR]: () => error(409, 'huesped.documento_en_uso'),
      [BUSCAR]: () => exito({ huespedes: [encontrada], hayMas: false }),
    });
    const usuario = await llenar();
    await usuario.click(screen.getByRole('radio', { name: 'Por teléfono' }));
    await usuario.click(screen.getByRole('checkbox'));
    await usuario.click(guardar());
    expect(await screen.findByText('Ese documento ya está registrado')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Abrir su ficha' })).toHaveAttribute(
      'href',
      `/huespedes/${encontrada.huespedId}`,
    );
  });

  it('si el texto cambió, trae el nuevo, desmarca la respuesta y reintenta con el mismo id', async () => {
    let autorizacion = ABIERTA;
    const { de } = renderizarApp('/huespedes/nuevo', {
      ...conHuespedes(),
      [AUTORIZACION]: () => exito(autorizacion),
      [REGISTRAR]: () => {
        if (autorizacion !== ABIERTA) return exito(luz);
        autorizacion = { ...ABIERTA, texto: 'Texto nuevo.', versionTexto: '2027-01-01' };
        return error(409, 'autorizacion.version_vieja');
      },
    });
    const usuario = await llenar();
    await usuario.click(screen.getByRole('radio', { name: 'En persona' }));
    await usuario.click(screen.getByRole('checkbox'));
    await usuario.click(guardar());
    expect(await screen.findByText('El texto de la autorización cambió')).toBeInTheDocument();
    expect(await screen.findByText('Texto nuevo.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    expect(screen.getByLabelText('Nombres')).toHaveValue('Luz Marina');
    await usuario.click(screen.getByRole('checkbox'));
    await usuario.click(guardar());
    await waitFor(() => {
      expect(de(REGISTRAR)).toHaveLength(2);
    });
    const [uno, dos] = de(REGISTRAR).map((l) => l.cuerpo as { huespedId: string });
    expect(dos?.huespedId).toBe(uno?.huespedId);
    expect(dos).toMatchObject({ autorizacion: { versionTexto: '2027-01-01' } });
  });

  it('ir a WhatsApp y volver sin señal no borra lo escrito', async () => {
    let conSenal = true;
    renderizarApp('/huespedes/nuevo', {
      ...conHuespedes(),
      [AUTORIZACION]: () => (conSenal ? exito(ABIERTA) : fallo({ tipo: 'red' })),
      [REGISTRAR]: () => error(409, 'autorizacion.version_vieja'),
    });
    const usuario = await llenar();
    conSenal = false;
    fireEvent(window, new Event('visibilitychange'));
    fireEvent(window, new Event('focus'));
    await usuario.click(screen.getByRole('radio', { name: 'En persona' }));
    await usuario.click(screen.getByRole('checkbox'));
    // El texto cambió y pedir el nuevo falla: tampoco se pierde.
    await usuario.click(guardar());
    expect(await screen.findByText('El texto de la autorización cambió')).toBeInTheDocument();
    expect(screen.getByLabelText('Nombres')).toHaveValue('Luz Marina');
  });

  it('si ya se había guardado sin que llegara la respuesta, lleva a esa ficha', async () => {
    const { de } = renderizarApp('/huespedes/nuevo', {
      ...conHuespedes(),
      [REGISTRAR]: () => error(409, 'huesped.id_en_uso'),
    });
    const usuario = await llenar();
    await usuario.click(screen.getByRole('radio', { name: 'En persona' }));
    await usuario.click(screen.getByRole('checkbox'));
    await usuario.click(guardar());
    expect(await screen.findByText('Ya habíamos guardado esta ficha')).toBeInTheDocument();
    const { huespedId } = de(REGISTRAR)[0]?.cuerpo as { huespedId: string };
    const confirmar = vi.spyOn(window, 'confirm');
    await usuario.click(screen.getByRole('link', { name: 'Abrir su ficha' }));
    expect(confirmar).not.toHaveBeenCalled();
    expect(de(FICHA)[0]?.parametros).toEqual({ huespedId });
  });

  it('un tipo de documento sin número no se descarta en silencio', async () => {
    const { de } = renderizarApp('/huespedes/nuevo', conHuespedes());
    const usuario = await llenar();
    await usuario.clear(screen.getByLabelText('Número de documento'));
    await usuario.type(screen.getByLabelText('Celular'), '3001234567');
    await usuario.click(screen.getByRole('radio', { name: 'En persona' }));
    await usuario.click(screen.getByRole('checkbox'));
    await usuario.click(guardar());
    expect(
      await screen.findByText('Escribe el número o quita el tipo de documento.'),
    ).toBeInTheDocument();
    expect(de(REGISTRAR)).toHaveLength(0);
  });
});
