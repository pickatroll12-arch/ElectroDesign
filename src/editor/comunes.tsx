// Partes del editor que comparten el modo plano (unifilar) y el simulador 3D.

import { useEffect, useState, type ReactNode } from 'react';
import type { Modo } from '../model/types';
import { addSheet, getState, irA, preguntar, redo, removeSheet, setSheet, undo, useStore } from '../model/store';
import { abrirConPregunta, confirmarDescarte, esEscritorio, guardarProyecto } from '../io/archivos';

export const esCampo = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
};

/** Título de la ventana y aviso del navegador al cerrar con cambios sin guardar. */
export function useVentana() {
  const fileName = useStore((s) => s.fileName);
  const dirty = useStore((s) => s.dirty);
  useEffect(() => {
    const antes = (e: BeforeUnloadEvent) => {
      if (getState().dirty && !window.electro) e.preventDefault();
    };
    window.addEventListener('beforeunload', antes);
    return () => window.removeEventListener('beforeunload', antes);
  }, []);
  useEffect(() => {
    document.title = `${dirty ? '• ' : ''}${fileName} - ElectroDesign`;
  }, [fileName, dirty]);
}

/** Atajos de archivo y de historial, iguales en todos los modos. Devuelve true si atendió la tecla. */
export function atajoComun(e: KeyboardEvent): boolean {
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (ctrl && k === 's') {
    e.preventDefault();
    void guardarProyecto(e.shiftKey);
    return true;
  }
  if (ctrl && k === 'o') {
    e.preventDefault();
    void abrirConPregunta();
    return true;
  }
  if (esCampo(e.target)) return true;
  if (ctrl && k === 'z') {
    e.preventDefault();
    if (e.shiftKey) redo();
    else undo();
    return true;
  }
  if (ctrl && k === 'y') {
    e.preventDefault();
    redo();
    return true;
  }
  return false;
}

/** Inicio de la barra superior: marca, archivo, exportación e historial. */
export function BarraArchivo({ exportar }: { exportar: { texto: string; accion: () => void }[] }) {
  const puedeDeshacer = useStore((s) => s.undo.length > 0);
  const puedeRehacer = useStore((s) => s.redo.length > 0);
  const [menu, setMenu] = useState(false);
  // El menú se cierra al tocar fuera de él o con Escape.
  useEffect(() => {
    if (!menu) return;
    const fuera = (e: Event) => {
      if (!(e.target as Element | null)?.closest?.('.desplegable')) setMenu(false);
    };
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    window.addEventListener('pointerdown', fuera, true);
    window.addEventListener('keydown', tecla, true);
    return () => {
      window.removeEventListener('pointerdown', fuera, true);
      window.removeEventListener('keydown', tecla, true);
    };
  }, [menu]);
  return (
    <>
      <button className="marca" onClick={() => void confirmarDescarte().then((ok) => ok && irA('inicio'))} title="Volver al inicio">
        ElectroDesign
      </button>
      <div className="grupo">
        <button onClick={() => void abrirConPregunta()} title="Abrir (Ctrl+O)">
          Abrir
        </button>
        <button onClick={() => void guardarProyecto()} title="Guardar (Ctrl+S)">
          Guardar
        </button>
        {/* En el navegador cada guardado ya es un archivo nuevo: solo hace falta en el escritorio. */}
        {esEscritorio() && (
          <button onClick={() => void guardarProyecto(true)} title="Guardar con otro nombre (Ctrl+Mayús+S)">
            Guardar como
          </button>
        )}
        <div className="desplegable">
          <button onClick={() => setMenu((v) => !v)} aria-expanded={menu}>
            Exportar
          </button>
          {menu && (
            <div className="menu" onClick={() => setMenu(false)}>
              {exportar.map((x) => (
                <button key={x.texto} onClick={x.accion}>
                  {x.texto}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="grupo">
        <button onClick={undo} disabled={!puedeDeshacer} title="Deshacer (Ctrl+Z)">
          Deshacer
        </button>
        <button onClick={redo} disabled={!puedeRehacer} title="Rehacer (Ctrl+Y)">
          Rehacer
        </button>
      </div>
    </>
  );
}

export function NombreArchivo() {
  const fileName = useStore((s) => s.fileName);
  const dirty = useStore((s) => s.dirty);
  return (
    <span className="archivo" title={fileName}>
      {dirty ? '• ' : ''}
      {fileName}
    </span>
  );
}

const NUEVAS: { modo: Modo; texto: string }[] = [
  { modo: 'unifilar', texto: 'Hoja unifilar' },
  { modo: 'tablero3d', texto: 'Tablero 3D' },
];

/** Pestañas de las hojas del proyecto, con el botón para agregar una hoja de cualquier modo. */
export function Hojas() {
  const sheets = useStore((s) => s.project.sheets);
  const sheetId = useStore((s) => s.sheetId);
  const [agregando, setAgregando] = useState(false);
  return (
    <div className="hojas">
      {sheets.map((h, i) => (
        <button key={h.id} className={h.id === sheetId ? 'activo' : ''} onClick={() => setSheet(h.id)} title={`Lámina ${i + 1} de ${sheets.length}`}>
          {h.name}
          {h.id === sheetId && sheets.length > 1 && (
            <span
              className="cerrar"
              role="button"
              aria-label={`Eliminar ${h.name}`}
              onClick={(e) => {
                e.stopPropagation();
                void preguntar(`¿Eliminar la hoja "${h.name}"?`, 'Eliminar').then((ok) => ok && removeSheet(h.id));
              }}
            >
              ×
            </span>
          )}
        </button>
      ))}
      {agregando ? (
        <>
          {NUEVAS.map((n) => (
            <button
              key={n.modo}
              className="mas"
              onClick={() => {
                setAgregando(false);
                addSheet(n.modo);
              }}
            >
              + {n.texto}
            </button>
          ))}
          <button className="mas" onClick={() => setAgregando(false)} aria-label="Cancelar">
            ×
          </button>
        </>
      ) : (
        <button className="mas" onClick={() => setAgregando(true)} title="Agregar hoja">
          +
        </button>
      )}
    </div>
  );
}

/** Botones que abren los paneles laterales en pantallas angostas. */
export function BotonesPaneles({
  panel,
  setPanel,
  izquierda,
}: {
  panel: 'paleta' | 'props' | null;
  setPanel: (p: 'paleta' | 'props' | null) => void;
  izquierda: ReactNode;
}) {
  return (
    <div className="movil-paneles">
      <button className={panel === 'paleta' ? 'activo' : ''} onClick={() => setPanel(panel === 'paleta' ? null : 'paleta')}>
        {izquierda}
      </button>
      <button className={panel === 'props' ? 'activo' : ''} onClick={() => setPanel(panel === 'props' ? null : 'props')}>
        Propiedades
      </button>
    </div>
  );
}
