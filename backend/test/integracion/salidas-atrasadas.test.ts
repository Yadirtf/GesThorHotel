import { describe, expect, it } from 'vitest';
import { contextoDe } from '../../src/compartido/aplicacion/acceso/contexto-de-peticion';
import { compartir } from '../../src/compartido/infraestructura/base-datos/compartir-transaccion';
import { CalendarioPg } from '../../src/modulos/reservas/infraestructura/calendario-pg';
import { habitacionesVendiblesPg } from '../../src/modulos/habitaciones/infraestructura/habitaciones-vendibles-pg';
import { ocupacionDelDiaPg } from '../../src/modulos/reservas/infraestructura/ocupacion-del-dia-pg';
import { codigo } from './apoyo-habitaciones';
import { filas } from './apoyo-huespedes';
import { limpiar, llegar } from './apoyo-llegadas';
import { estadoDe, pagada, salir, siguiente } from './apoyo-salidas';
import { dia, ejecutor, hotel } from './apoyo-reservas';

/** Limpia desde hace unos días. */
const marcada = async (habitacionId: string, dias: number) => {
  await limpiar(habitacionId);
  await filas(
    `WITH sin_reglas AS (SELECT set_config('session_replication_role', 'replica', true))
     UPDATE estados_habitacion SET marcada_en = marcada_en - make_interval(days => $2)
       FROM sin_reglas WHERE habitacion_id = $1`,
    [habitacionId, dias],
  );
};
describe('anotado un día tarde', () => {
  /** Se iba ayer; se corre por debajo, porque la API no vende hacia atrás. */
  const deAyer = async () => {
    const r = await pagada();
    await filas(
      `WITH sin_reglas AS (SELECT set_config('session_replication_role', 'replica', true))
       UPDATE estadias SET entrada = entrada - 1, salida = salida - 1 FROM sin_reglas WHERE reserva_id = $1`,
      [r.id],
    );
    return r;
  };
  it('si no la han limpiado queda sucia; si ya la limpiaron, sigue lista', async () => {
    const [una, otra] = [await deAyer(), await deAyer()];
    await marcada(una.habitacionId, 3);
    await limpiar(otra.habitacionId);
    expect([await salir(una.id), await salir(otra.id)]).toEqual(['ok', 'ok']);
    expect(await estadoDe(una.habitacionId)).toBe('sucia');
    expect(await estadoDe(otra.habitacionId)).toBe('limpia');
  });

  it('con otra persona adentro no la ensucia, y a quien limpia no se le dice que ya salió', async () => {
    const { id, habitacionId } = await pagada();
    const otra = await siguiente(habitacionId, habitacionId);
    await salir(id);
    await limpiar(habitacionId);
    expect(codigo(await llegar(otra))).toBe('ok');
    const hoy = await ejecutor.ejecutar(contextoDe(hotel.centro), (tx) =>
      ocupacionDelDiaPg.leer(compartir(tx), dia(0)),
    );
    expect(hoy.get(habitacionId)).toEqual({ situacion: 'sale', yaSalio: false });
  });
});

it('el calendario dice quién ya salió', async () => {
  const { id } = await pagada();
  const calendario = new CalendarioPg(ejecutor, habitacionesVendiblesPg);
  const suya = async () => {
    const ventana = { desde: dia(0), hasta: dia(1) };
    const { estadias } = await calendario.leer(contextoDe(hotel.centro), ventana, dia(0));
    return estadias.find((e) => e.reservaId === id);
  };
  expect(await suya()).toMatchObject({ alojado: true, yaSalio: false });
  await salir(id);
  expect(await suya()).toMatchObject({ alojado: true, yaSalio: true });
});
