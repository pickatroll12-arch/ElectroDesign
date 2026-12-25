// Tipos y estado que comparten las vistas del tablero. Va aparte de la vista
// 3D para que usarlos no obligue a cargar el motor 3D.

import type { Cara } from '../model/types';

/** Posición del puntero o de la pieza que se mueve, sobre una cara. */
export interface Cursor {
  cara: Cara;
  x: number;
  y: number;
}

export type EstadoPuerta = 'oculta' | 'abierta' | 'cerrada';
export type Vista = 'frente' | 'iso' | 'entradas';

/** Vista 3D abierta en este momento, para sacar la imagen PNG desde el menú. */
export const vistaActiva: { escena: { capturar(anchoPx?: number): string } | null } = { escena: null };
