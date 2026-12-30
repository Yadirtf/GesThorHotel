import { describe, expect, it, vi } from 'vitest';

import type { ListaGuardada } from '../dominio/lista-guardada';
import { crearListaDelDia } from './lista-del-dia';

const ANA = { sedeId: 's1', miembroId: 'ana' };
const LISTA: ListaGuardada = {
  ...ANA,
  sede: 'Centro',
  cuenta: 'ana@hotel.co',
  leidaEn: 1,
  datos: {
    fecha: '2026-12-29',
    pisos: [],
    tareas: [
      {
        ...{ habitacionId: 'h101', numero: '101', pisoId: null, estado: 'sucia' },
        ...{ situacion: 'sale', yaSalio: true, cambioId: 'c1' },
      },
    ],
  },
};

function preparar(ahora = '2026-12-29T18:00:00Z') {
  const celular = { guardada: null as ListaGuardada | null, hora: new Date(ahora) };
  const almacen = {
    leer: async () => {
      await Promise.resolve();
      return celular.guardada;
    },
    guardar: async (lista: ListaGuardada | null) => {
      await Promise.resolve();
      celular.guardada = lista;
    },
  };
  return { celular, lista: crearListaDelDia(almacen, () => celular.hora) };
}

describe('La lista de hoy guardada en el celular (#104)', () => {
  it('se guarda sin decir quién sale ni quién durmió', async () => {
    const { lista } = preparar();
    await lista.guardar(LISTA);
    const [tarea] = lista.ver()?.datos.tareas ?? [];
    expect(tarea).toMatchObject({ numero: '101', cambioId: 'c1', situacion: null, yaSalio: false });
  });

  it('solo sirve ese día, con la hora de Colombia', async () => {
    const { lista, celular } = preparar();
    await lista.guardar(LISTA);
    celular.hora = new Date('2026-12-30T04:59:00Z');
    await lista.revisar();
    expect(lista.ver()).not.toBeNull();
    celular.hora = new Date('2026-12-30T05:00:00Z');
    await lista.revisar();
    expect(lista.ver()).toBeNull();
    expect(celular.guardada).toBeNull();
  });

  it('al llegar una marca queda como en la API, para marcar otra vez sobre ese cambio', async () => {
    const { lista } = preparar();
    const alCambiar = vi.fn();
    await lista.guardar(LISTA);
    const dejar = lista.suscribir(alCambiar);
    const marca = {
      ...{
        ...ANA,
        id: 'm1',
        orden: 1,
        habitacionId: 'h101',
        numero: '101',
        nuevo: 'limpia' as const,
      },
      ...{ sobre: 'c1', fecha: '2026-12-29', intentada: true, rechazo: null },
    };
    await lista.anotar({ ...marca, miembroId: 'bea' });
    expect(alCambiar).not.toHaveBeenCalled();
    await lista.anotar(marca);
    expect(alCambiar).toHaveBeenCalledOnce();
    expect(lista.ver()?.datos.tareas[0]).toMatchObject({ estado: 'limpia', cambioId: 'm1' });
    dejar();
  });

  it('no queda la de quien salió, la de otra persona ni la de otra sede', async () => {
    const { lista, celular } = preparar();
    for (const quien of [null, { ...ANA, miembroId: 'bea' }, { ...ANA, sedeId: 's2' }]) {
      await lista.guardar(LISTA);
      await lista.conservarSolo(ANA);
      expect(celular.guardada).not.toBeNull();
      // Casi a la vez: gana lo último que se pidió.
      void lista.guardar(LISTA);
      await lista.conservarSolo(quien);
      expect(celular.guardada).toBeNull();
    }
  });
});
