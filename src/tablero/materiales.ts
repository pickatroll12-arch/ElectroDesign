// Lista de materiales del tablero, agrupada por equipo.

import type { Tablero } from '../model/types';
import { ITEMS, getItem, num } from './catalogo';

export interface FilaMaterial {
  cantidad: number;
  unidad: 'un' | 'm';
  descripcion: string;
  /** Designaciones de los equipos de la fila: "Q1, Q2, Q3". */
  designacion: string;
  marca: string;
}

/** Orden natural: Q2 va antes que Q10. */
const natural = (a: string, b: string) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' });

export function descripcionGabinete(t: Tablero): string {
  const g = t.gabinete;
  const d = g.datos;
  const partes = [
    `Gabinete ${(d.material || 'Metálico').toLowerCase()} ${(d.montaje || 'Mural').toLowerCase()}`,
    `${g.ancho} x ${g.alto} x ${g.fondo} mm`,
  ];
  if (d.ip?.trim()) partes.push(d.ip.trim());
  return `${partes.join(', ')}, con placa de montaje${d.cubierta === 'No' ? '' : ' y cubierta cubre equipos'}`;
}

export function listaMateriales(t: Tablero): FilaMaterial[] {
  const filas: FilaMaterial[] = [
    {
      cantidad: 1,
      unidad: 'un',
      descripcion: descripcionGabinete(t),
      designacion: t.gabinete.datos.nombre?.trim() ?? '',
      marca: t.gabinete.datos.marca?.trim() ?? '',
    },
  ];

  interface Grupo {
    orden: number;
    fila: FilaMaterial;
    tags: string[];
  }
  const grupos = new Map<string, Grupo>();
  for (const p of t.piezas) {
    const item = getItem(p.item);
    const descripcion = item.descripcion(p.props);
    const marca = p.props.marca?.trim() ?? '';
    const clave = `${item.id}|${descripcion}|${marca}`;
    let g = grupos.get(clave);
    if (!g) {
      g = {
        orden: ITEMS.indexOf(item),
        fila: { cantidad: 0, unidad: item.lineal ? 'm' : 'un', descripcion, designacion: '', marca },
        tags: [],
      };
      grupos.set(clave, g);
    }
    if (item.lineal) g.fila.cantidad += num(p.props.largo, 0) / 1000;
    else if (item.id === 'bornes') g.fila.cantidad += Math.max(1, Math.round(num(p.props.cantidad, 1)));
    else g.fila.cantidad += 1;
    const tag = p.props.tag?.trim();
    if (tag) g.tags.push(tag);
  }

  const ordenados = [...grupos.values()].sort((a, b) => a.orden - b.orden || natural(a.fila.descripcion, b.fila.descripcion));
  for (const g of ordenados) {
    if (g.fila.unidad === 'm') g.fila.cantidad = Math.ceil(g.fila.cantidad * 100 - 1e-6) / 100;
    g.fila.designacion = [...new Set(g.tags)].sort(natural).join(', ');
    filas.push(g.fila);
  }
  return filas;
}

export const cantidadTexto = (f: FilaMaterial) =>
  f.unidad === 'm' ? `${f.cantidad.toFixed(2).replace('.', ',')} m` : String(f.cantidad);

/** Lista en CSV con punto y coma, que es como lo abren las planillas en español. */
export function materialesCSV(t: Tablero): string {
  const celda = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lineas = [['Ítem', 'Cantidad', 'Unidad', 'Descripción', 'Designación', 'Marca y modelo']];
  listaMateriales(t).forEach((f, i) => {
    lineas.push([
      String(i + 1),
      f.unidad === 'm' ? f.cantidad.toFixed(2).replace('.', ',') : String(f.cantidad),
      f.unidad,
      f.descripcion,
      f.designacion,
      f.marca,
    ]);
  });
  // La marca de orden de bytes hace que la planilla lea bien las tildes.
  return '\ufeff' + lineas.map((l) => l.map(celda).join(';')).join('\r\n') + '\r\n';
}
