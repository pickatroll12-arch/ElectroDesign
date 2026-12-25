import { useEffect, useState } from 'react';
import type { Pt } from '../model/types';
import {
  currentSheet,
  deleteSelection,
  duplicateSelection,
  getState,
  moveSelectionFrom,
  rotateSelection,
  select,
  setTool,
  setWireTipo,
  useStore,
  avisar,
} from '../model/store';
import { GRID } from '../model/geometry';
import { exportarPDF, exportarSVG } from '../io/exportar';
import { Canvas } from './Canvas';
import { Palette } from './Palette';
import { Properties } from './Properties';
import { TIPOS_CONDUCTOR, type WireTipo } from '../model/conductores';
import { getSymbol } from '../symbols';
import { BarraArchivo, BotonesPaneles, Hojas, NombreArchivo, atajoComun, useVentana } from './comunes';
import { EditorTablero } from '../tablero/EditorTablero';

/** Las cajas y contornos se dibujan arrastrando, no con un clic. */
const dibujaArrastrando = (tool: string) => {
  const r = getSymbol(tool.slice(8)).redim;
  return !!r && !r.soloAncho;
};

async function exportar(tipo: 'pdf' | 'pdf-hoja' | 'svg') {
  const s = getState();
  try {
    if (tipo === 'svg') await exportarSVG(s.project, currentSheet(s), s.fileName);
    else await exportarPDF(s.project, tipo === 'pdf' ? s.project.sheets : [currentSheet(s)], s.fileName);
  } catch (e) {
    avisar(`No se pudo exportar. ${e instanceof Error ? e.message : String(e)}`);
  }
}

/** Cada hoja se edita con la pantalla de su modo. */
export function Editor() {
  const modo = useStore((s) => currentSheet(s).modo);
  return modo === 'tablero3d' ? <EditorTablero /> : <EditorPlano />;
}

function EditorPlano() {
  const tool = useStore((s) => s.tool);
  const wireTipo = useStore((s) => s.wireTipo);
  const haySeleccion = useStore((s) => s.selection.length > 0);
  const [cursor, setCursor] = useState<{ p: Pt | null; k: number }>({ p: null, k: 1 });
  const [panel, setPanel] = useState<'paleta' | 'props' | null>(null);
  useVentana();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (atajoComun(e)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (ctrl && k === 'd') {
        e.preventDefault();
        duplicateSelection();
      } else if (ctrl && k === 'a') {
        e.preventDefault();
        const h = currentSheet();
        setTool('seleccionar');
        select([...h.instances.map((i) => i.id), ...h.wires.map((w) => w.id)]);
      } else if (k === 'delete' || k === 'backspace') {
        e.preventDefault();
        deleteSelection();
      } else if (k === 'r' && !ctrl) {
        rotateSelection();
      } else if (k === 'c' && !ctrl) {
        setTool('conductor');
      } else if (k === 't' && !ctrl) {
        setWireTipo('tierra');
      } else if (k === 'b' && !ctrl) {
        setTool('colocar:tablero');
      } else if (k === 'v' && !ctrl) {
        setTool('seleccionar');
      } else if (k === 'h' && !ctrl) {
        setTool('mover');
      } else if (k.startsWith('arrow')) {
        const sel = getState().selection;
        if (sel.length === 0) return;
        e.preventDefault();
        const d = { arrowleft: [-GRID, 0], arrowright: [GRID, 0], arrowup: [0, -GRID], arrowdown: [0, GRID] }[k];
        if (d) moveSelectionFrom(currentSheet(), sel, d[0], d[1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const herramienta = (id: 'seleccionar' | 'mover' | 'conductor', texto: string, atajo: string) => (
    <button className={tool === id ? 'activo' : ''} onClick={() => setTool(id)} title={`${texto} (${atajo})`}>
      {texto}
    </button>
  );

  return (
    <div className="editor">
      <header className="barra">
        <BarraArchivo
          exportar={[
            { texto: 'PDF de todo el proyecto', accion: () => void exportar('pdf') },
            { texto: 'PDF de esta hoja', accion: () => void exportar('pdf-hoja') },
            { texto: 'SVG de esta hoja', accion: () => void exportar('svg') },
          ]}
        />
        <div className="grupo">
          {herramienta('seleccionar', 'Seleccionar', 'V')}
          {herramienta('mover', 'Mover vista', 'H')}
          {herramienta('conductor', 'Conductor', 'C')}
          <select
            className="tipo-conductor"
            value={wireTipo}
            onChange={(e) => setWireTipo(e.target.value as WireTipo)}
            title="Tipo de conductor que se va a trazar (T: tierra de protección)"
            aria-label="Tipo de conductor"
          >
            {TIPOS_CONDUCTOR.map((t) => (
              <option key={t.id} value={t.id}>
                {t.nombre}
              </option>
            ))}
          </select>
          <button
            className={tool === 'colocar:tablero' ? 'activo' : ''}
            onClick={() => setTool('colocar:tablero')}
            title="Dibujar el contorno de un tablero arrastrando (B)"
          >
            Caja
          </button>
        </div>
        <div className="grupo">
          <button onClick={rotateSelection} disabled={!haySeleccion} title="Rotar 90° (R)">
            Rotar
          </button>
          <button onClick={deleteSelection} disabled={!haySeleccion} title="Eliminar (Supr)">
            Eliminar
          </button>
          <button onClick={() => window.dispatchEvent(new Event('ed:ajustar'))} title="Ver la hoja completa">
            Ajustar
          </button>
        </div>
        <NombreArchivo />
      </header>

      <div className="cuerpo">
        <aside className={`lateral izq ${panel === 'paleta' ? 'abierto' : ''}`}>
          <Palette onElegir={() => setPanel(null)} />
        </aside>
        <main className="area">
          <Canvas onCursor={(p, k) => setCursor({ p, k })} />
          <div className="ayuda-herramienta">
            {tool === 'conductor' && 'Haz clic en un borne para empezar. Clic en el plano agrega un quiebre; doble clic o Enter termina; Esc cancela.'}
            {tool.startsWith('colocar:') &&
              (dibujaArrastrando(tool)
                ? 'Arrastra sobre el plano para dibujar la caja. Después puedes ajustarla desde sus esquinas.'
                : 'Haz clic en el plano para colocar el símbolo. Esc para terminar.')}
          </div>
        </main>
        <aside className={`lateral der ${panel === 'props' ? 'abierto' : ''}`}>
          <Properties />
        </aside>
      </div>

      <footer className="pie">
        <BotonesPaneles panel={panel} setPanel={setPanel} izquierda="Símbolos" />
        <Hojas />
        <span className="estado">
          {cursor.p ? `X ${cursor.p.x.toFixed(0)}  Y ${cursor.p.y.toFixed(0)} mm` : ''}
          {'   '}Grilla {GRID} mm{'   '}SEC / RIC
        </span>
      </footer>
    </div>
  );
}
