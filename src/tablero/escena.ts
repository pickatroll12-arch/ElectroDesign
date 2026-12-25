// Escena 3D del tablero: gabinete, placa, puerta y equipos. No sabe nada de
// React: recibe el tablero y lo dibuja, y responde qué hay bajo el puntero.

import {
  AmbientLight,
  Box3,
  BoxGeometry,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Object3D,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Cara, Gabinete, Pieza, Tablero } from '../model/types';
import { dimsPieza, getItem } from './catalogo';
import { ESPESOR, Z_PLACA, caraDims, estorbos, margenPlaca, rielDe, vaEnRiel } from './geometria';
import { CILINDRO, CUBO, PLANO, construir, material, realce, type ModeloPieza } from './modelos';

import type { EstadoPuerta, Vista } from './vista';

interface Nodo {
  firma: string;
  cara: Cara;
  cont: Group;
  modelo: ModeloPieza;
  marca: 'sel' | 'problema' | null;
  realce: Group | null;
}

const COLOR_SELECCION = '#f2b632';
const COLOR_PROBLEMA = '#e5484d';
const COLOR_FANTASMA = '#3b9cff';
const FOV = 32;

const ARISTAS_CAJA = new EdgesGeometry(new BoxGeometry(1, 1, 1));
const LINEA_GABINETE = new LineBasicMaterial({ color: '#4c545d' });

const sinPuntero = (o: Object3D) => o.traverse((h) => (h.raycast = () => {}));

export class Escena {
  readonly lienzo: HTMLCanvasElement;
  readonly controles: OrbitControls;
  private readonly renderer: WebGLRenderer;
  private readonly escena = new Scene();
  private readonly camara = new PerspectiveCamera(FOV, 1, 10, 30000);
  private readonly caja = new Group();
  private readonly puerta = new Group();
  private readonly anclas: Record<Cara, Group> = { placa: new Group(), puerta: new Group(), base: new Group() };
  private readonly nodos = new Map<string, Nodo>();
  private readonly rayo = new Raycaster();
  private gabinete: Gabinete | null = null;
  private piezas: readonly Pieza[] = [];
  /** Hoja de la puerta: lo que queda detrás de ella no se puede tocar. */
  private hoja: Mesh | null = null;
  private firmaGabinete = '';
  private estadoPuerta: EstadoPuerta = 'oculta';
  private fantasma: { firma: string; cont: Group; modelo: ModeloPieza } | null = null;
  private pendiente = false;
  private liberada = false;
  /** Vista pedida con un botón; se pierde cuando la persona mueve la cámara. */
  private vistaFija: Vista | null = null;
  private ancho = 1;
  private alto = 1;

  constructor(contenedor: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.lienzo = this.renderer.domElement;
    this.lienzo.className = 'lienzo3d';
    contenedor.appendChild(this.lienzo);

    this.escena.add(new AmbientLight(0xffffff, 0.85), new HemisphereLight(0xffffff, 0x9299a1, 0.75));
    const sol = new DirectionalLight(0xffffff, 1.55);
    sol.position.set(-0.5, 0.75, 1);
    const relleno = new DirectionalLight(0xffffff, 0.4);
    relleno.position.set(0.9, -0.3, 0.5);
    this.escena.add(sol, relleno);

    this.escena.add(this.caja, this.anclas.placa, this.anclas.base, this.puerta);
    this.puerta.add(this.anclas.puerta);
    this.anclas.puerta.position.z = ESPESOR;
    // En la pared inferior, "y" es la distancia al fondo y "afuera" es hacia abajo.
    this.anclas.base.rotation.x = Math.PI / 2;
    this.puerta.visible = false;

    this.controles = new OrbitControls(this.camara, this.lienzo);
    this.controles.enableDamping = false;
    this.controles.rotateSpeed = 0.8;
    this.controles.zoomSpeed = 1.2;
    this.controles.screenSpacePanning = true;
    this.controles.addEventListener('change', this.pedir);
    this.controles.addEventListener('start', this.soltarVista);
    this.lienzo.addEventListener('webglcontextrestored', this.pedir);
  }

  private soltarVista = () => {
    this.vistaFija = null;
  };

  // ---------- dibujo ----------

  /** Pide un cuadro nuevo. Solo se dibuja cuando algo cambió. */
  pedir = () => {
    if (this.pendiente || this.liberada) return;
    this.pendiente = true;
    requestAnimationFrame(() => {
      this.pendiente = false;
      if (!this.liberada) this.dibujar();
    });
  };

  private dibujar() {
    // El plano cercano acompaña al zoom para no perder precisión de profundidad.
    const dist = this.camara.position.distanceTo(this.controles.target);
    this.camara.near = Math.max(4, dist / 60);
    this.camara.far = Math.max(8000, dist * 12);
    this.camara.updateProjectionMatrix();
    this.renderer.render(this.escena, this.camara);
  }

  tamano(ancho: number, alto: number) {
    if (ancho < 2 || alto < 2) return;
    this.ancho = ancho;
    this.alto = alto;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(ancho, alto, false);
    const antes = this.camara.aspect;
    this.camara.aspect = ancho / alto;
    this.camara.updateProjectionMatrix();
    // Si la ventana cambió de forma y nadie movió la cámara, se vuelve a encuadrar.
    if (this.vistaFija && Math.abs(antes - this.camara.aspect) > 0.01) this.vista(this.vistaFija);
    this.dibujar();
  }

  // ---------- gabinete ----------

  private armarGabinete(g: Gabinete) {
    for (const h of [...this.caja.children]) this.caja.remove(h);
    for (const h of [...this.puerta.children]) if (h !== this.anclas.puerta) this.puerta.remove(h);
    const { ancho: a, alto: h, fondo: f } = g;
    const m = margenPlaca(g);
    const chapa = material('#cdd2d7');
    const pared = (x: number, y: number, z: number, w: number, l: number, rx: number, ry: number) => {
      const p = new Mesh(PLANO, chapa);
      p.scale.set(w, l, 1);
      p.position.set(x, y, z);
      p.rotation.set(rx, ry, 0);
      this.caja.add(p);
    };
    // Las paredes solo se ven desde adentro: así nunca tapan el interior.
    pared(a / 2, h / 2, 0, a, h, 0, 0);
    pared(0, h / 2, f / 2, f, h, 0, Math.PI / 2);
    pared(a, h / 2, f / 2, f, h, 0, -Math.PI / 2);
    pared(a / 2, h, f / 2, a, f, Math.PI / 2, 0);
    pared(a / 2, 0, f / 2, a, f, -Math.PI / 2, 0);
    const borde = new LineSegments(ARISTAS_CAJA, LINEA_GABINETE);
    borde.scale.set(a, h, f);
    borde.position.set(a / 2, h / 2, f / 2);
    this.caja.add(borde);

    // Placa de montaje galvanizada, sobre cuatro pernos.
    const lim = caraDims(g, 'placa');
    const placa = new Mesh(CUBO, material('#b3bac1', 'brillo'));
    placa.scale.set(lim.w, lim.h, 2);
    placa.position.set(a / 2, h / 2, Z_PLACA - 1);
    this.caja.add(placa);
    for (const [x, y] of [
      [m + 12, m + 12],
      [a - m - 12, m + 12],
      [m + 12, h - m - 12],
      [a - m - 12, h - m - 12],
    ]) {
      const perno = new Mesh(CILINDRO, material('#8a9097', 'brillo'));
      perno.rotation.x = Math.PI / 2;
      perno.scale.set(9, Z_PLACA + 3, 9);
      perno.position.set(x, y, (Z_PLACA + 3) / 2);
      this.caja.add(perno);
    }
    sinPuntero(this.caja);

    this.anclas.placa.position.set(m, m, Z_PLACA);

    // Puerta con la bisagra a la izquierda.
    this.puerta.position.set(0, 0, f);
    const hoja = new Mesh(CUBO, material('#cdd2d7'));
    hoja.scale.set(a, h, ESPESOR);
    hoja.position.set(a / 2, h / 2, ESPESOR / 2);
    const cerradura = new Mesh(CILINDRO, material('#3a3f45', 'brillo'));
    cerradura.rotation.x = Math.PI / 2;
    cerradura.scale.set(22, 8, 22);
    cerradura.position.set(a - 28, h / 2, ESPESOR + 4);
    const marco = new LineSegments(ARISTAS_CAJA, LINEA_GABINETE);
    marco.scale.set(a, h, ESPESOR);
    marco.position.copy(hoja.position);
    sinPuntero(cerradura);
    sinPuntero(marco);
    this.hoja = hoja;
    this.puerta.add(hoja, cerradura, marco);
  }

  // ---------- equipos ----------

  private armar(p: Pieza): { cont: Group; modelo: ModeloPieza } {
    const modelo = construir(p);
    const cont = new Group();
    if (p.rot === 90) {
      modelo.grupo.rotation.z = Math.PI / 2;
      modelo.grupo.position.x = modelo.dims.h;
    }
    cont.add(modelo.grupo);
    return { cont, modelo };
  }

  /** Altura sobre la placa a la que queda un equipo: los de riel van sobre su riel. */
  private static zDe(p: Pieza, piezas: readonly Pieza[]): number {
    if (getItem(p.item).cara !== 'placa' || !vaEnRiel(p)) return 0;
    const riel = rielDe(p, piezas);
    return riel ? dimsPieza(riel).d : 7.5;
  }

  /** Pone la escena al día con el tablero. Solo rearma los equipos que cambiaron. */
  sincronizar(t: Tablero) {
    const g = t.gabinete;
    this.piezas = t.piezas;
    const firma = `${g.ancho}|${g.alto}|${g.fondo}`;
    const primera = !this.gabinete;
    const cambio = firma !== this.firmaGabinete;
    this.gabinete = g;
    if (cambio) {
      this.firmaGabinete = firma;
      this.armarGabinete(g);
      this.setPuerta(this.estadoPuerta);
      if (primera) this.vista('iso');
      else this.encuadrar();
    }
    const vistos = new Set<string>();
    for (const p of t.piezas) {
      vistos.add(p.id);
      const firmaPieza = `${p.item}|${p.rot}|${JSON.stringify(p.props)}`;
      let n = this.nodos.get(p.id);
      if (!n || n.firma !== firmaPieza) {
        const marca = n?.marca ?? null;
        if (n) this.quitar(n);
        const cara = getItem(p.item).cara;
        const { cont, modelo } = this.armar(p);
        cont.userData.pieza = p.id;
        n = { firma: firmaPieza, cara, cont, modelo, marca: null, realce: null };
        this.anclas[cara].add(cont);
        this.nodos.set(p.id, n);
        if (marca) this.marcarNodo(n, marca, p);
      }
      n.cont.position.set(p.x, p.y, Escena.zDe(p, t.piezas));
    }
    for (const [id, n] of this.nodos) {
      if (vistos.has(id)) continue;
      this.quitar(n);
      this.nodos.delete(id);
    }
    this.pedir();
  }

  private quitar(n: Nodo) {
    n.cont.removeFromParent();
    n.modelo.liberar();
  }

  private cajaRealce(color: string, p: Pieza, relleno: number): Group {
    const d = dimsPieza(p);
    const enPlaca = getItem(p.item).cara === 'placa';
    const r = realce(color, 0, 0, enPlaca ? 0 : -d.d, d.w, d.h, enPlaca ? d.d : d.d + d.frente, relleno);
    sinPuntero(r);
    return r;
  }

  private marcarNodo(n: Nodo, marca: Nodo['marca'], p: Pieza) {
    if (n.marca === marca && (marca === null || n.realce)) return;
    n.realce?.removeFromParent();
    n.realce = null;
    n.marca = marca;
    if (!marca) return;
    n.realce = this.cajaRealce(marca === 'sel' ? COLOR_SELECCION : COLOR_PROBLEMA, p, marca === 'sel' ? 0.2 : 0.12);
    n.cont.add(n.realce);
  }

  /** Destaca la selección y los equipos con problemas de montaje. */
  marcar(t: Tablero, seleccion: ReadonlySet<string>, problemas: ReadonlySet<string>) {
    for (const p of t.piezas) {
      const n = this.nodos.get(p.id);
      if (n) this.marcarNodo(n, seleccion.has(p.id) ? 'sel' : problemas.has(p.id) ? 'problema' : null, p);
    }
    this.pedir();
  }

  /** Muestra el equipo que se está por colocar, o lo quita con null. */
  mostrarFantasma(p: Pieza | null, piezas: readonly Pieza[] = []) {
    if (!p) {
      if (!this.fantasma) return;
      this.fantasma.cont.removeFromParent();
      this.fantasma.modelo.liberar();
      this.fantasma = null;
      this.pedir();
      return;
    }
    const firma = `${p.item}|${p.rot}|${JSON.stringify(p.props)}`;
    if (!this.fantasma || this.fantasma.firma !== firma) {
      this.mostrarFantasma(null);
      const { cont, modelo } = this.armar(p);
      cont.add(this.cajaRealce(COLOR_FANTASMA, p, 0.25));
      sinPuntero(cont);
      this.anclas[getItem(p.item).cara].add(cont);
      this.fantasma = { firma, cont, modelo };
    }
    this.fantasma.cont.position.set(p.x, p.y, Escena.zDe(p, piezas));
    this.pedir();
  }

  // ---------- puerta y cámara ----------

  setPuerta(estado: EstadoPuerta) {
    this.estadoPuerta = estado;
    this.puerta.visible = estado !== 'oculta';
    this.puerta.rotation.y = estado === 'abierta' ? -1.92 : 0;
    this.pedir();
  }

  /** Esquinas de lo que tiene que caber en la vista: el gabinete y, si se pide, la puerta abierta. */
  private esquinas(g: Gabinete, conPuerta: boolean): Vector3[] {
    const pts: Vector3[] = [];
    for (const x of [0, g.ancho]) for (const y of [0, g.alto]) for (const z of [0, g.fondo]) pts.push(new Vector3(x, y, z));
    if (conPuerta && this.estadoPuerta === 'abierta') {
      this.puerta.updateMatrixWorld(true);
      for (const y of [0, g.alto]) pts.push(this.puerta.localToWorld(new Vector3(g.ancho, y, 0)));
    }
    return pts;
  }

  /** Punto al que mirar y distancia para que los puntos quepan vistos desde una dirección. */
  private encajar(dir: Vector3, pts: Vector3[]): { centro: Vector3; dist: number } {
    const adelante = dir.clone().normalize();
    const derecha = new Vector3().crossVectors(new Vector3(0, 1, 0), adelante);
    if (derecha.lengthSq() < 1e-6) derecha.set(1, 0, 0);
    derecha.normalize();
    const arriba = new Vector3().crossVectors(adelante, derecha).normalize();
    const centro = new Box3().setFromPoints(pts).getCenter(new Vector3());
    const tanV = Math.tan((FOV * Math.PI) / 360);
    const tanH = tanV * this.camara.aspect;
    let dist = 0;
    // Dos pasadas: la primera centra lo que se ve y la segunda mide la distancia.
    for (let pasada = 0; pasada < 2; pasada++) {
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      dist = 0;
      for (const p of pts) {
        const v = p.clone().sub(centro);
        const x = v.dot(derecha);
        const y = v.dot(arriba);
        const z = v.dot(adelante);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        dist = Math.max(dist, z + Math.abs(x) / tanH, z + Math.abs(y) / tanV);
      }
      if (pasada === 0) centro.addScaledVector(derecha, (x0 + x1) / 2).addScaledVector(arriba, (y0 + y1) / 2);
    }
    return { centro, dist: dist * 1.06 };
  }

  private mirar(centro: Vector3, dir: Vector3, dist: number) {
    this.controles.target.copy(centro);
    this.camara.position.copy(centro).addScaledVector(dir.clone().normalize(), dist);
    this.camara.up.set(0, 1, 0);
    this.controles.minDistance = 60;
    this.controles.maxDistance = Math.max(dist * 6, 4000);
    this.controles.update();
    this.pedir();
  }

  vista(v: Vista) {
    const g = this.gabinete;
    if (!g) return;
    if (v === 'entradas') {
      // Desde arriba y de frente, mirando la pared inferior.
      const piso = [0, g.ancho].flatMap((x) => [0, g.fondo].flatMap((z) => [0, g.alto * 0.3].map((y) => new Vector3(x, y, z))));
      const dir = new Vector3(0, 0.82, 0.58);
      const { centro, dist } = this.encajar(dir, piso);
      this.mirar(centro, dir, dist);
    } else {
      // De frente se encuadra el gabinete; en perspectiva también la puerta si está abierta.
      const dir = v === 'iso' ? new Vector3(0.62, 0.36, 1) : new Vector3(0, 0, 1);
      const { centro, dist } = this.encajar(dir, this.esquinas(g, v === 'iso'));
      this.mirar(centro, dir, dist);
    }
    this.vistaFija = v;
  }

  /** Vuelve a mostrar todo el tablero sin cambiar la dirección desde la que se mira. */
  encuadrar() {
    const g = this.gabinete;
    if (!g) return;
    const dir = this.camara.position.clone().sub(this.controles.target);
    if (dir.lengthSq() < 1) dir.set(0, 0, 1);
    const { centro, dist } = this.encajar(dir, this.esquinas(g, true));
    this.mirar(centro, dir, dist);
  }

  // ---------- puntero ----------

  private apuntar(cx: number, cy: number) {
    const r = this.lienzo.getBoundingClientRect();
    const ndc = new Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.camara.updateMatrixWorld();
    this.rayo.setFromCamera(ndc, this.camara);
  }

  /** Equipo bajo el puntero. `z` es la altura del punto tocado sobre su cara. */
  elegir(cx: number, cy: number): { id: string; cara: Cara; z: number } | null {
    this.apuntar(cx, cy);
    const candidatos: Object3D[] = [];
    for (const n of this.nodos.values()) if (n.cara !== 'puerta' || this.puerta.visible) candidatos.push(n.cont);
    if (this.hoja && this.puerta.visible) candidatos.push(this.hoja);
    type Tocado = { id: string; cara: Cara; z: number };
    let primero: Tocado | null = null;
    for (const hit of this.rayo.intersectObjects(candidatos, true)) {
      if (hit.object === this.hoja) break;
      let o: Object3D | null = hit.object;
      while (o && !o.userData.pieza) o = o.parent;
      if (!o) continue;
      const id: string = o.userData.pieza;
      const n = this.nodos.get(id);
      if (!n || (primero && primero.id === id)) continue;
      const local = this.anclas[n.cara].worldToLocal(hit.point.clone());
      const tocado: Tocado = { id, cara: n.cara, z: local.z };
      const pieza = this.piezas.find((p) => p.id === id);
      if (!primero) {
        if (pieza?.item !== 'canaleta') return tocado;
        primero = tocado;
        continue;
      }
      // Lo primero fue una canaleta. Si el rayo sigue hasta un equipo que quedó
      // metido en ella, se toma el equipo: de otro modo no se podría alcanzar.
      const canaleta = primero.id;
      if (pieza && estorbos(pieza, this.piezas).some((e) => e.id === canaleta)) return tocado;
    }
    return primero;
  }

  /** Punto de una cara bajo el puntero, en las coordenadas en que se guardan las piezas. */
  puntoEnCara(cara: Cara, cx: number, cy: number, z = 0): { x: number; y: number } | null {
    this.apuntar(cx, cy);
    const ancla = this.anclas[cara];
    ancla.updateWorldMatrix(true, false);
    const rayo = this.rayo.ray.clone().applyMatrix4(new Matrix4().copy(ancla.matrixWorld).invert());
    if (Math.abs(rayo.direction.z) < 1e-6) return null;
    const k = (z - rayo.origin.z) / rayo.direction.z;
    if (k <= 0) return null;
    return { x: rayo.origin.x + rayo.direction.x * k, y: rayo.origin.y + rayo.direction.y * k };
  }

  /** Dónde cae en la ventana un punto de una cara. */
  aPantalla(cara: Cara, x: number, y: number, z = 0): { x: number; y: number } {
    const ancla = this.anclas[cara];
    ancla.updateWorldMatrix(true, false);
    this.camara.updateMatrixWorld();
    const v = new Vector3(x, y, z).applyMatrix4(ancla.matrixWorld).project(this.camara);
    const r = this.lienzo.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  // ---------- imagen ----------

  /** Imagen PNG de la vista actual, sobre fondo blanco y sin marcas de selección. */
  capturar(anchoPx = 2400): string {
    const ocultos: Object3D[] = [];
    for (const n of this.nodos.values()) if (n.realce) ocultos.push(n.realce);
    if (this.fantasma) ocultos.push(this.fantasma.cont);
    ocultos.forEach((o) => (o.visible = false));
    const ratio = this.renderer.getPixelRatio();
    const altoPx = Math.round((anchoPx * this.alto) / this.ancho);
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(anchoPx, altoPx, false);
    this.escena.background = new Color('#ffffff');
    this.dibujar();
    const url = this.lienzo.toDataURL('image/png');
    this.escena.background = null;
    ocultos.forEach((o) => (o.visible = true));
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.ancho, this.alto, false);
    this.dibujar();
    return url;
  }

  liberar() {
    this.liberada = true;
    this.controles.removeEventListener('change', this.pedir);
    this.controles.removeEventListener('start', this.soltarVista);
    this.controles.dispose();
    this.lienzo.removeEventListener('webglcontextrestored', this.pedir);
    for (const n of this.nodos.values()) n.modelo.liberar();
    this.nodos.clear();
    this.fantasma?.modelo.liberar();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.lienzo.remove();
  }
}
