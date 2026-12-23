import { useMutation } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { FilaEscrita } from '../../dominio/columnas';
import type { ErrorLectura, FilaPorCrear } from '../../dominio/importacion';
import type { Inventario } from '../../dominio/inventario';
import { type Revision, revisarFilas } from '../../dominio/revisar-filas';
import { useCasosInventario } from '../contexto-inventario';
import { useRefrescarInventario } from '../use-inventario';

/** El id va con el contenido: reintentar lo mismo no crea dos veces, y otra lista nunca usa un id ya gastado. */
function crearIds() {
  let ultimo = { filas: '', id: '' };
  return {
    para(porCrear: readonly FilaPorCrear[]): string {
      const filas = JSON.stringify(porCrear);
      if (ultimo.filas !== filas) ultimo = { filas, id: crypto.randomUUID() };
      return ultimo.id;
    },
    renovar() {
      ultimo = { filas: '', id: '' };
    },
  };
}

type Lectura =
  | { readonly estado: 'sin-archivo' | 'leyendo' | 'leida' }
  | { readonly estado: 'error'; readonly error: ErrorLectura };

/**
 * El archivo elegido y su envío. Las filas se guardan sin interpretar: se vuelven a comparar con la sede cada vez que
 * cambia el inventario.
 */
export function useImportar(
  sedeId: string,
  inventario: Inventario,
  alEnviada: (importacionId: string) => void,
) {
  const { importacion } = useCasosInventario();
  const refrescar = useRefrescarInventario(sedeId);
  const [lectura, setLectura] = useState<Lectura>({ estado: 'sin-archivo' });
  // Aparte de la lectura: si el segundo archivo no se puede abrir, el primero sigue en la pantalla.
  const [filas, setFilas] = useState<readonly FilaEscrita[] | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [ids] = useState(crearIds);
  const turno = useRef(0);
  const revision = useMemo(() => filas && revisarFilas(filas, inventario), [filas, inventario]);

  const envio = useMutation({
    mutationFn: (porCrear: readonly FilaPorCrear[]) =>
      importacion.enviar(ids.para(porCrear), porCrear),
    onSuccess: (r) => {
      if (r.ok) alEnviada(r.valor.importacionId);
      else if (r.error.tipo === 'filas' || r.error.tipo === 'ya-existen') void refrescar();
    },
  });

  const elegir = async (archivo: File) => {
    turno.current += 1;
    const mio = turno.current;
    envio.reset();
    setLectura({ estado: 'leyendo' });
    const leido = await importacion.leerArchivo(archivo);
    // Si mientras tanto eligió otro, vale el último.
    if (mio !== turno.current) return;
    setVuelta((n) => n + 1);
    if (leido.ok) setFilas(leido.valor);
    setLectura(leido.ok ? { estado: 'leida' } : { estado: 'error', error: leido.error });
  };

  return {
    lectura,
    revision,
    /** Cambia con cada archivo leído, para llevar el foco al resultado. */
    vuelta,
    envio,
    elegir: (archivo: File) => void elegir(archivo),
    /** Tras un intento que no terminó: el siguiente va con otro id. */
    renovar: () => {
      ids.renovar();
      envio.reset();
    },
  };
}
export type ImportarVivo = ReturnType<typeof useImportar>;

/** Avisa a la página si salir perdería el archivo ya leído o el tipo a medio escribir. */
export function useAvisarPendiente(
  revision: Revision | null,
  editandoTipo: boolean,
  alPendiente: (pendiente: boolean) => void,
): void {
  const conArchivo = revision !== null && (revision.porCrear.length > 0 || revision.filasMalas > 0);
  const pendiente = conArchivo || editandoTipo;
  useEffect(() => {
    alPendiente(pendiente);
  }, [pendiente, alPendiente]);
}
