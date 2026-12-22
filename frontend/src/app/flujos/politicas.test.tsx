import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { exito } from '@gesthor/dominio';

import { CON_SESION, error, type Manejadores, renderizarApp } from './app-falsa';
import { ANA, SEDE_A } from './datos-equipo';

/** Políticas de la sede (#70): quien administra las define y recepción las consulta. */
const LEER = 'GET /api/v1/politicas';
const GUARDAR = 'PUT /api/v1/politicas';
const DEFECTO = {
  horaEntrada: '15:00',
  horaSalida: '12:00',
  diasCancelacionGratis: null,
  recibeNinos: true,
  recibeMascotas: false,
  version: 0,
};
const con = (
  politicas: object = DEFECTO,
  permisos = ['reservas.gestionar', 'politicas.gestionar'],
): Manejadores => ({
  ...CON_SESION,
  'GET /api/v1/mi-acceso': () =>
    exito({
      miembroId: ANA,
      esDueno: false,
      sedes: [{ sedeId: SEDE_A, nombre: 'Centro', rol: 'administrador', permisos }],
    }),
  [LEER]: () => exito(politicas),
});
const guardar = () => screen.getByRole('button', { name: 'Guardar' });
const opcion = (grupo: string, nombre: string) =>
  within(screen.getByRole('group', { name: grupo })).getByRole('radio', { name: nombre });
const COBRO = '¿Cobras si el huésped cancela tarde o no llega?';

describe('Políticas de la sede', () => {
  it('desde Inicio, la primera vez se revisan y se guardan; las frases cambian al elegir', async () => {
    const { de } = renderizarApp('/', {
      ...con(),
      [GUARDAR]: (cuerpo) => exito({ ...(cuerpo as object), version: 1 }),
    });
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('link', { name: 'Ver políticas' }));
    expect(await screen.findByText('Revisa estas políticas')).toBeInTheDocument();
    expect(screen.getByText('Puedes cancelar sin costo.')).toBeInTheDocument();
    expect(screen.queryByText('¿Hasta cuándo puede cancelar gratis?')).not.toBeInTheDocument();
    await usuario.selectOptions(screen.getByLabelText(/Check-in desde/), '14:00');
    await usuario.click(opcion(COBRO, 'Sí, el 20 % del total'));
    expect(opcion('¿Hasta cuándo puede cancelar gratis?', '1 día antes')).toBeChecked();
    await usuario.click(opcion('¿Hasta cuándo puede cancelar gratis?', '3 días antes'));
    await usuario.click(opcion('¿Recibes mascotas?', 'Sí'));
    expect(
      screen.getByText(/^Cancelas gratis hasta las 2:00 p\. m\., 3 días antes de tu llegada\./),
    ).toBeInTheDocument();
    await usuario.click(guardar());
    expect(await screen.findByText('Guardaste las políticas')).toBeInTheDocument();
    expect(screen.queryByText('Revisa estas políticas')).not.toBeInTheDocument();
    expect(de(GUARDAR).map((l) => l.cuerpo)).toEqual([
      { ...DEFECTO, horaEntrada: '14:00', diasCancelacionGratis: 3, recibeMascotas: true },
    ]);
    expect(screen.getByLabelText(/Check-in desde/)).toHaveValue('14:00');
  });

  it('recepción solo ve lo que le dice al huésped; los demás roles, a quién pedirlo', async () => {
    renderizarApp('/politicas', con(DEFECTO, ['reservas.gestionar']));
    expect(
      await screen.findByRole('region', { name: 'Así se lo dices al huésped' }),
    ).toHaveTextContent('Puedes llegar desde las 3:00 p. m.');
    expect(screen.queryByRole('button', { name: 'Guardar' })).not.toBeInTheDocument();
    expect(screen.queryByText('Revisa estas políticas')).not.toBeInTheDocument();
  });

  it('sin permiso de reservas no las pide', async () => {
    const { de } = renderizarApp('/politicas', con(DEFECTO, []));
    expect(
      await screen.findByText('Las políticas las ve quien atiende reservas'),
    ).toBeInTheDocument();
    expect(de(LEER)).toHaveLength(0);
  });

  it('la salida después de la entrada se marca sin llamar a la API', async () => {
    const { de } = renderizarApp('/politicas', con());
    const usuario = userEvent.setup();
    await usuario.selectOptions(await screen.findByLabelText(/Check-out hasta/), '16:00');
    expect(screen.getByText(/Revisa los horarios/)).toBeInTheDocument();
    await usuario.click(guardar());
    await waitFor(() => {
      expect(screen.getByLabelText(/Check-out hasta/)).toHaveFocus();
    });
    expect(screen.getByLabelText(/Check-out hasta/)).toHaveAccessibleDescription(
      /a la misma hora del check-in o antes/,
    );
    expect(de(GUARDAR)).toHaveLength(0);
  });

  it('si otra persona las cambió, muestra las de ahora y deja decidir', async () => {
    let vigentes: object = { ...DEFECTO, version: 1 };
    let version = 1;
    const { de } = renderizarApp('/politicas', {
      ...con(),
      [LEER]: () => exito(vigentes),
      [GUARDAR]: (cuerpo) => {
        const c = cuerpo as { version: number };
        if (c.version !== version) return error(409, 'politicas.version_vieja');
        return exito({ ...c, version: version + 1 });
      },
    });
    const usuario = userEvent.setup();
    await screen.findByText('Puedes cancelar sin costo.');
    await usuario.click(opcion('¿Recibes niños?', 'No'));
    vigentes = { ...DEFECTO, recibeMascotas: true, version: 2 };
    version = 2;
    await usuario.click(guardar());
    const aviso = await screen.findByRole('alert');
    expect(aviso).toHaveTextContent('Alguien más cambió estas políticas');
    expect(aviso).toHaveTextContent('Recibimos mascotas.');
    expect(opcion('¿Recibes niños?', 'No')).toBeChecked();
    await usuario.click(guardar());
    expect(await screen.findByText('Guardaste las políticas')).toBeInTheDocument();
    expect(de(GUARDAR).at(-1)?.cuerpo).toMatchObject({ version: 2, recibeNinos: false });
  });

  it('puede tomar las de la otra persona', async () => {
    let vigentes: object = { ...DEFECTO, version: 1 };
    renderizarApp('/politicas', {
      ...con(),
      [LEER]: () => exito(vigentes),
      [GUARDAR]: () => error(409, 'politicas.version_vieja'),
    });
    const usuario = userEvent.setup();
    await screen.findByText('Puedes cancelar sin costo.');
    await usuario.click(opcion('¿Recibes niños?', 'No'));
    vigentes = { ...DEFECTO, recibeMascotas: true, version: 2 };
    await usuario.click(guardar());
    await usuario.click(await screen.findByRole('button', { name: 'Usar las de ahora' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('No tienes que guardar nada más.')).toBeInTheDocument();
    expect(opcion('¿Recibes mascotas?', 'Sí')).toBeChecked();
    expect(opcion('¿Recibes niños?', 'Sí')).toBeChecked();
  });

  it('sin conexión conserva lo elegido, y pregunta antes de salir con cambios', async () => {
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const { enrutador } = renderizarApp('/politicas', {
      ...con(),
      [GUARDAR]: () => error(500),
    });
    const usuario = userEvent.setup();
    await screen.findByText('Puedes cancelar sin costo.');
    await usuario.click(opcion('¿Recibes niños?', 'No'));
    await usuario.click(guardar());
    expect(await screen.findByText('Lo que elegiste sigue aquí.')).toBeInTheDocument();
    expect(opcion('¿Recibes niños?', 'No')).toBeChecked();
    void enrutador.navigate({ to: '/' });
    await waitFor(() => {
      expect(confirmar).toHaveBeenCalledOnce();
    });
    confirmar.mockRestore();
  });

  it('si después de guardar falla otro guardado, ya no dice que se guardó', async () => {
    let falla = false;
    renderizarApp('/politicas', {
      ...con(),
      [GUARDAR]: (cuerpo) => (falla ? error(500) : exito({ ...(cuerpo as object), version: 1 })),
    });
    const usuario = userEvent.setup();
    await screen.findByText('Puedes cancelar sin costo.');
    await usuario.click(guardar());
    expect(await screen.findByText('Guardaste las políticas')).toBeInTheDocument();
    falla = true;
    await usuario.click(opcion('¿Recibes niños?', 'No'));
    await usuario.click(guardar());
    expect(await screen.findByText('Lo que elegiste sigue aquí.')).toBeInTheDocument();
    expect(screen.queryByText('Guardaste las políticas')).not.toBeInTheDocument();
  });

  it('si no cargan, lo dice y reintenta', async () => {
    let falla = true;
    renderizarApp('/politicas', {
      ...con(),
      [LEER]: () => (falla ? error(500) : exito(DEFECTO)),
    });
    expect(await screen.findByText('No pudimos cargar las políticas')).toBeInTheDocument();
    falla = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Puedes cancelar sin costo.')).toBeInTheDocument();
  });
});
