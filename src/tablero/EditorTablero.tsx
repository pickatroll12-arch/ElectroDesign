// Pantalla del modo simulador: catálogo de equipos, vista 3D o plana del
// tablero y panel de propiedades, avisos y materiales.

import { Component, Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { avisar, currentSheet, getState, select, setTool, useStore } from '../model/store';
import { exportarCSV, exportarPDF, exportarPNG, exportarSVG } from '../io/exportar';
import { BarraArchivo, BotonesPaneles, Hojas, NombreArchivo, atajoComun, useVentana } from '../editor/comunes';
import { esItemConocido, getItem } from './catalogo';
import { nombreDe } from './avisos';
import { colocarEnLibre, duplicar, eliminar, empujar, girar, tableroActual } from './acciones';
import { PaletaTablero } from './PaletaTablero';
import { PanelTablero } from './PanelTablero';
import { Vista2D } from './Vista2D';
import { vistaActiva, type Cursor, type EstadoPuerta, type Vista } from './vista';

// El motor 3D pesa: se descarga solo al abrir un tablero.
const Vista3D = lazy(() => import('./Vista3D'));

/** Si la vista 3D falla al cargar o al dibujar, se sigue trabajando en la vista plana. */
class Barrera extends Component<{ children: ReactNode; onError: (motivo: string) => void }, { roto: boolean }> {
  state = { roto: false };
  static getDerivedStateFromError() {
    return { roto: true };
  }
  componentDidCatch(e: unknown) {
    this.props.onError(e instanceof Error ? e.message : String(e));
  }
  render() {
    return this.state.roto ? null : this.props.children;
  }
}

const NOMBRE_CARA = { placa: 'Placa', puerta: 'Puerta', base: 'Pared inferior' } as const;

const pedirVista = (v: Vista | 'encuadrar') => window.dispatchEvent(new CustomEvent('ed:vista3d', { detail: v }));

const error = (e: unknown) => avisar(`No se pudo exportar. ${e instanceof Error ? e.message : String(e)}`);

function exportar(tipo: 'pdf' | 'pdf-hoja' | 'svg' | 'png' | 'csv') {
  const s = getState();
  const hoja = currentSheet(s);
  let tarea: Promise<unknown>;
  if (tipo === 'svg') tarea = exportarSVG(s.project, hoja, s.fileName);
  else if (tipo === 'pdf' || tipo === 'pdf-hoja') tarea = exportarPDF(s.project, tipo === 'pdf' ? s.project.sheets : [hoja], s.fileName);
  else if (tipo === 'csv') tarea = hoja.tablero ? exportarCSV(hoja.tablero, s.fileName, hoja.name) : Promise.resolve();
  else {
    const e = vistaActiva.escena;
    if (!e) {
      avisar('La imagen se saca de la vista 3D: ábrela y vuelve a exportar. Si este equipo no puede mostrarla, el PDF del plano trae las mismas vistas de frente.');
      return;
    }
    tarea = Promise.resolve().then(() => exportarPNG(e.capturar(), s.fileName, hoja.name));
  }
  tarea.catch(error);
}

export function EditorTablero() {
  const sheet = useStore((s) => currentSheet(s));
  const tool = useStore((s) => s.tool);
  const selection = useStore((s) => s.selection);
  const tablero = sheet.tablero;
  const [vista, setVista] = useState<'3d' | '2d'>('3d');
  const [sin3d, setSin3d] = useState(false);
  const [puerta, setPuerta] = useState<EstadoPuerta>('oculta');
  const [panel, setPanel] = useState<'paleta' | 'props' | null>(null);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  useVentana();

  const item = tool.startsWith('colocar:') && esItemConocido(tool.slice(8)) ? getItem(tool.slice(8)) : null;

  // Al elegir un equipo se muestra la cara donde va: la puerta para lo que va
  // en ella, el interior para lo demás.
  useEffect(() => {
    if (!item) return;
    if (item.cara === 'puerta') setPuerta('cerrada');
    else setPuerta((p) => (p === 'cerrada' ? 'oculta' : p));
    if (item.cara === 'base') pedirVista('entradas');
  }, [item]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (atajoComun(e)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const sel = getState().selection;
      if (ctrl && k === 'd') {
        e.preventDefault();
        duplicar(sel);
      } else if (ctrl && k === 'a') {
        e.preventDefault();
        setTool('seleccionar');
        select(tableroActual()?.piezas.map((p) => p.id) ?? []);
      } else if (k === 'delete' || k === 'backspace') {
        e.preventDefault();
        eliminar(sel);
      } else if (k === 'escape') {
        if (getState().tool !== 'seleccionar') setTool('seleccionar');
        else select([]);
      } else if (k === 'r' && !ctrl) {
        girar(sel);
      } else if (k === 'v' && !ctrl) {
        setTool('seleccionar');
      } else if (k.startsWith('arrow') && sel.length) {
        e.preventDefault();
        const paso = e.shiftKey ? 10 : 1;
        const d = { arrowleft: [-paso, 0], arrowright: [paso, 0], arrowup: [0, paso], arrowdown: [0, -paso] }[k];
        if (d) empujar(sel, d[0], d[1]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!tablero) return null;

  const alFallar3d = (motivo: string) => {
    setSin3d(true);
    setVista('2d');
    console.warn('Vista 3D no disponible:', motivo);
    avisar('Este equipo no pudo abrir la vista 3D. Puedes armar el tablero en la vista plana: se guarda y se exporta igual.');
  };

  const haySeleccion = selection.length > 0;
  const seleccionada = selection.length === 1 ? tablero.piezas.find((p) => p.id === selection[0]) : null;

  return (
    <div className="editor tablero">
      <header className="barra">
        <BarraArchivo
          exportar={[
            { texto: 'PDF de todo el proyecto', accion: () => exportar('pdf') },
            { texto: 'PDF de esta hoja: plano de disposición', accion: () => exportar('pdf-hoja') },
            { texto: 'SVG de esta hoja', accion: () => exportar('svg') },
            { texto: 'Imagen PNG de la vista 3D', accion: () => exportar('png') },
            { texto: 'Lista de materiales (CSV)', accion: () => exportar('csv') },
          ]}
        />
        <div className="grupo">
          <button className={vista === '3d' ? 'activo' : ''} onClick={() => setVista('3d')} disabled={sin3d} title="Vista 3D del tablero">
            3D
          </button>
          <button className={vista === '2d' ? 'activo' : ''} onClick={() => setVista('2d')} title="Vista plana: las caras del tablero de frente">
            Plana
          </button>
        </div>
        <div className="grupo">
          {vista === '3d' && (
            <>
              <button onClick={() => pedirVista('frente')} title="Mirar el tablero de frente">
                Frente
              </button>
              <button onClick={() => pedirVista('iso')} title="Mirar el tablero en perspectiva">
                Perspectiva
              </button>
              <button onClick={() => pedirVista('entradas')} title="Mirar la pared inferior, por donde entran los cables">
                Entradas
              </button>
            </>
          )}
          <button onClick={() => pedirVista('encuadrar')} title="Ver el tablero completo">
            Ajustar
          </button>
          {vista === '3d' && (
            <select
              className="tipo-conductor"
              value={puerta}
              onChange={(e) => setPuerta(e.target.value as EstadoPuerta)}
              aria-label="Puerta del gabinete"
              title="Puerta del gabinete"
            >
              <option value="oculta">Sin puerta</option>
              <option value="abierta">Puerta abierta</option>
              <option value="cerrada">Puerta cerrada</option>
            </select>
          )}
        </div>
        <NombreArchivo />
      </header>

      <div className="cuerpo">
        <aside className={`lateral izq ${panel === 'paleta' ? 'abierto' : ''}`}>
          <PaletaTablero onElegir={() => setPanel(null)} />
        </aside>
        <main className="area area-tablero">
          {vista === '3d' ? (
            <Barrera onError={alFallar3d}>
              <Suspense fallback={<p className="cargando">Cargando la vista 3D…</p>}>
                <Vista3D key={sheet.id} tablero={tablero} puerta={puerta} onCursor={setCursor} onSinWebGL={alFallar3d} />
              </Suspense>
            </Barrera>
          ) : (
            <Vista2D key={sheet.id} tablero={tablero} onCursor={setCursor} />
          )}
          {item ? (
            <div className="barra-colocar">
              <span>
                <strong>{item.nombre}.</strong> Toca el lugar donde va{item.cara === 'puerta' ? ', en la puerta' : item.cara === 'base' ? ', en la pared inferior' : ''}.
              </span>
              <button onClick={() => colocarEnLibre(item.id)} title="Lo pone en el primer espacio libre">
                Poner en el primer espacio libre
              </button>
              <button className="principal" onClick={() => setTool('seleccionar')} title="Terminar (Esc)">
                Terminar
              </button>
            </div>
          ) : haySeleccion ? (
            <div className="barra-colocar seleccion">
              <span>
                <strong>{seleccionada ? nombreDe(seleccionada) : `${selection.length} equipos`}</strong>
              </span>
              <button onClick={() => girar(selection)}>Girar</button>
              <button onClick={() => duplicar(selection)}>Duplicar</button>
              <button onClick={() => eliminar(selection)}>Eliminar</button>
              <button className="principal" onClick={() => setPanel('props')}>
                Propiedades
              </button>
            </div>
          ) : (
            <div className="ayuda-herramienta">
              {vista === '3d'
                ? 'Arrastra para girar la vista. Con la rueda o dos dedos acercas y desplazas. Toca un equipo para seleccionarlo y arrástralo para moverlo.'
                : 'Arrastra el fondo para desplazar la vista y usa la rueda o dos dedos para acercar. Toca un equipo para seleccionarlo y arrástralo para moverlo.'}
            </div>
          )}
        </main>
        <aside className={`lateral der ${panel === 'props' ? 'abierto' : ''}`}>
          <PanelTablero
            tablero={tablero}
            sheet={sheet}
            onVerAviso={(a) => {
              // Si el aviso es de algo montado en la puerta, se muestra la puerta.
              const enPuerta = tablero.piezas.some((p) => a.piezas.includes(p.id) && getItem(p.item).cara === 'puerta');
              if (enPuerta) setPuerta((p) => (p === 'oculta' ? 'cerrada' : p));
              setPanel(null);
            }}
          />
        </aside>
      </div>

      <footer className="pie">
        <BotonesPaneles panel={panel} setPanel={setPanel} izquierda="Equipos" />
        <Hojas />
        <span className="estado">
          {seleccionada
            ? `${NOMBRE_CARA[getItem(seleccionada.item).cara]}   X ${seleccionada.x.toFixed(0)}  Y ${seleccionada.y.toFixed(0)} mm`
            : cursor
              ? `${NOMBRE_CARA[cursor.cara]}   X ${cursor.x.toFixed(0)}  Y ${cursor.y.toFixed(0)} mm`
              : ''}
          {'   '}SEC / RIC N°02
        </span>
      </footer>
    </div>
  );
}
