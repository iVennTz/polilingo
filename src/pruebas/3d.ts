// La escena de la prueba C: 30 toros generados aquí, una luz y la cámara girando. Mide los cuadros por segundo del
// teléfono con distintas cantidades de caras, sueltos y en un solo `BatchedMesh`. No usa nada de la app salvo los
// estilos.
import {
  BatchedMesh,
  Color,
  DirectionalLight,
  Euler,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import '../styles/tokens.css';
import '../styles/base.css';

const FACES = [100_000, 60_000, 30_000] as const;
type Faces = (typeof FACES)[number];

// Un toro tiene 2 × radiales × tubulares caras. Con estas mallas los 30 objetos suman justo cada total.
const MESHES: Record<Faces, { objects: number; radial: number; tubular: number }[]> = {
  100_000: [
    { objects: 10, radial: 36, tubular: 46 },
    { objects: 20, radial: 38, tubular: 44 },
  ],
  60_000: [{ objects: 30, radial: 25, tubular: 40 }],
  30_000: [{ objects: 30, radial: 20, tubular: 25 }],
};
const OBJECTS = 30;
const TORUS_RADIUS = 0.8;
const TORUS_TUBE = 0.3;
/** Radio de la esfera en que se reparten los objetos. */
const SPREAD = 5;
/** Todo lo dibujado cabe en esta esfera. */
const BOUNDS = SPREAD + TORUS_RADIUS + TORUS_TUBE;
const FIELD_OF_VIEW = 50;
const WINDOW_MS = 5000;
const REFRESH_MS = 500;
/** Con más que esto entre dos cuadros algo detuvo el dibujo (otra aplicación encima, la pantalla apagada). */
const STALL_MS = 1000;

interface Reading {
  average: number;
  minimum: number;
}

const button = (selector: string) => document.querySelector<HTMLButtonElement>(selector)!;
const element = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const fps = element('[data-testid="fps"]');
const canvas = document.querySelector('canvas')!;
const facesButtons = FACES.map((value) => ({ value, control: button(`[data-faces="${value}"]`) }));
const batchedButton = button('#batched');
const loseButton = button('#lose');

let faces: Faces = 100_000;
let batched = false;
/** La última lectura de cada combinación que ya se dibujó 5 segundos seguidos. */
const readings = new Map<string, Reading>();
const readingKey = (value: Faces, inBatch: boolean) => `${value} ${inBatch}`;
const readingOf = (value: Faces, inBatch: boolean) => readings.get(readingKey(value, inBatch));
let recovery: 'sí' | 'no' | 'sin probar' = 'sin probar';
/** Lo que se sabe del teléfono; se llena al crear el renderizador. */
let support = { webgl2: false, multiDraw: false, gpu: 'no informado' };

const number = (value: number) => value.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const count = (value: number) => value.toLocaleString('es-CL');
const yesNo = (value: boolean) => (value ? 'sí' : 'no');
const readingText = (reading: Reading) => `promedio ${number(reading.average)}, mínimo ${number(reading.minimum)}`;

function report(): string {
  const loose = FACES.map((value) => {
    const reading = readingOf(value, false);
    return `${count(value)} caras: ${reading ? readingText(reading) : 'sin medir'}`;
  });
  const inBatch = FACES.flatMap((value) => {
    const reading = readingOf(value, true);
    return reading ? [`BatchedMesh, ${count(value)} caras: ${readingText(reading)}`] : [];
  });
  return [
    'Prueba 3D de Polilingo (cuadros por segundo)',
    `Navegador: ${navigator.userAgent}`,
    ...loose,
    ...(inBatch.length > 0 ? inBatch : ['BatchedMesh: sin medir']),
    `WebGL 2: ${yesNo(support.webgl2)}`,
    `WEBGL_multi_draw: ${yesNo(support.multiDraw)}`,
    `navigator.gpu: ${yesNo('gpu' in navigator)}`,
    `Procesador gráfico: ${support.gpu}`,
    `Se recuperó tras perder el contexto: ${recovery}`,
  ].join('\n');
}

button('#copy').addEventListener('click', async () => {
  const text = report();
  // El texto queda a la vista: si el navegador no deja copiar, se selecciona a mano.
  element('#report').textContent = text;
  try {
    await navigator.clipboard.writeText(text);
    element('#status').textContent = 'Copiado';
  } catch {
    element('#status').textContent = 'No se pudo copiar. Selecciona el texto de abajo.';
  }
});

/** Un valor de `tokens.css`. */
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

/** Dónde va cada objeto: repartidos en una esfera y cada uno girado distinto. */
function placement(index: number): Matrix4 {
  const y = 1 - (2 * (index + 0.5)) / OBJECTS;
  const angle = index * Math.PI * (3 - Math.sqrt(5));
  const ring = Math.sqrt(1 - y * y);
  const position = new Vector3(Math.cos(angle) * ring, y, Math.sin(angle) * ring).multiplyScalar(SPREAD);
  const rotation = new Quaternion().setFromEuler(new Euler(index * 0.7, index * 1.3, 0));
  return new Matrix4().compose(position, rotation, new Vector3(1, 1, 1));
}

function start(renderer: WebGLRenderer) {
  const gl = renderer.getContext();
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
  support = {
    webgl2: true,
    multiDraw: gl.getExtension('WEBGL_multi_draw') !== null,
    gpu: debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : 'no informado',
  };

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new Scene();
  // El fondo va en la escena: el color de borrado del renderizador se pierde al recuperar el contexto.
  scene.background = new Color(token('color-surface'));
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 100);
  // La única luz va con la cámara: lo que se ve queda iluminado en toda la vuelta.
  const light = new DirectionalLight(0xffffff, 3);
  light.position.set(4, 4, 0);
  camera.add(light);
  const stage = new Group();
  scene.add(camera, stage);
  const material = new MeshStandardMaterial({ color: token('color-primary') });

  /** Arma los 30 objetos y devuelve cómo liberarlos. */
  function build(): () => void {
    const kinds = MESHES[faces].map(({ objects, radial, tubular }) => ({
      objects,
      geometry: new TorusGeometry(TORUS_RADIUS, TORUS_TUBE, radial, tubular),
    }));
    // La geometría de cada uno de los 30 objetos.
    const pieces = kinds.flatMap(({ objects, geometry }) => Array.from({ length: objects }, () => geometry));
    const freeGeometries = () => {
      for (const { geometry } of kinds) geometry.dispose();
    };

    // En los dos casos se dibuja siempre todo, mire donde mire la cámara: así las caras son las que dice el botón.
    if (!batched) {
      for (const [index, geometry] of pieces.entries()) {
        const mesh = new Mesh(geometry, material);
        mesh.applyMatrix4(placement(index));
        mesh.frustumCulled = false;
        stage.add(mesh);
      }
      return () => {
        stage.clear();
        freeGeometries();
      };
    }
    const vertices = kinds.reduce((total, { geometry }) => total + geometry.getAttribute('position').count, 0);
    const indices = kinds.reduce((total, { geometry }) => total + geometry.getIndex()!.count, 0);
    const batch = new BatchedMesh(OBJECTS, vertices, indices, material);
    const ids = new Map(kinds.map(({ geometry }) => [geometry, batch.addGeometry(geometry)]));
    for (const [index, geometry] of pieces.entries())
      batch.setMatrixAt(batch.addInstance(ids.get(geometry)!), placement(index));
    batch.frustumCulled = false;
    batch.perObjectFrustumCulled = false;
    stage.add(batch);
    freeGeometries(); // el lote ya tiene su copia
    return () => {
      stage.clear();
      batch.dispose();
    };
  }

  /** Los instantes de los cuadros de los últimos 5 segundos. */
  let frames: number[] = [];
  /** Los primeros cuadros de una escena nueva suben la geometría y compilan: no se miden. */
  let warmup = 2;
  let shownAt = 0;
  let measured = false;
  let lost = false;
  let restored = false;

  /** Empieza a contar de nuevo: la medida es de 5 segundos seguidos dibujando lo mismo. */
  function restart() {
    frames = [];
    warmup = 2;
    measured = false;
    shownAt = 0;
    if (!lost) fps.textContent = 'Cuadros por segundo: midiendo…';
  }

  function measure(now: number) {
    const last = frames.at(-1);
    // Un corte no es parte de la medida: se empieza de nuevo en vez de darla por buena.
    if (last !== undefined && now - last > STALL_MS) {
      restart();
      return;
    }
    frames.push(now);
    while (frames.length > 1 && now - frames[1] >= WINDOW_MS) frames.shift();
    const span = now - frames[0];
    const full = span >= WINDOW_MS;
    if (frames.length < 2 || (now - shownAt < REFRESH_MS && (measured || !full))) return;
    shownAt = now;
    const longest = frames.reduce((max, time, i) => (i === 0 ? max : Math.max(max, time - frames[i - 1])), 0);
    // El mínimo es el del cuadro que más tardó.
    const reading = { average: ((frames.length - 1) * 1000) / span, minimum: 1000 / longest };
    if (full) {
      measured = true;
      readings.set(readingKey(faces, batched), reading);
    }
    const what = `${count(faces)} caras${batched ? ' en BatchedMesh' : ''}`;
    fps.textContent = `${what}: ${readingText(reading)} cuadros por segundo (${full ? 'medido' : 'midiendo…'})`;
  }

  let free = build();
  function rebuild() {
    free();
    free = build();
    restart();
    for (const { value, control } of facesButtons) control.setAttribute('aria-pressed', String(value === faces));
    batchedButton.setAttribute('aria-pressed', String(batched));
  }
  for (const { value, control } of facesButtons)
    control.addEventListener('click', () => {
      faces = value;
      rebuild();
    });
  batchedButton.addEventListener('click', () => {
    batched = !batched;
    rebuild();
  });

  // `WebGLRenderer` ya atiende estos dos eventos y rehace su estado; aquí solo se anota qué pasó.
  canvas.addEventListener('webglcontextlost', () => {
    lost = true;
    recovery = 'no';
    restart();
    fps.textContent = 'Contexto gráfico perdido';
  });
  canvas.addEventListener('webglcontextrestored', () => {
    lost = false;
    restored = true;
    restart();
  });
  loseButton.addEventListener('click', () => {
    if (lost) return;
    renderer.forceContextLoss();
    // Perdido así, el navegador no lo devuelve solo.
    setTimeout(() => renderer.forceContextRestore(), 1000);
  });
  // Con la pantalla apagada o en otra pestaña no se dibuja.
  document.addEventListener('visibilitychange', restart);

  const halfView = (FIELD_OF_VIEW * Math.PI) / 360;
  let distance = 0;
  new ResizeObserver(() => {
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    camera.aspect = canvas.clientWidth / canvas.clientHeight;
    camera.updateProjectionMatrix();
    // Lejos lo justo para que todo quepa, también con la pantalla angosta.
    distance = BOUNDS / Math.sin(Math.min(halfView, Math.atan(Math.tan(halfView) * camera.aspect)));
  }).observe(canvas);

  renderer.setAnimationLoop((now: number) => {
    // Sin contexto no se dibuja nada; sin tamaño todavía no hay dónde.
    if (lost || distance === 0) return;
    const turn = now * 0.0003;
    camera.position.set(Math.sin(turn) * distance, distance * 0.25, Math.cos(turn) * distance);
    camera.lookAt(0, 0, 0);
    renderer.render(scene, camera);
    if (restored) {
      restored = false;
      recovery = 'sí';
    }
    if (warmup > 0) warmup--;
    else measure(now);
  });
}

let renderer: WebGLRenderer | undefined;
try {
  renderer = new WebGLRenderer({ canvas, antialias: true });
} catch {
  // Three.js ya escribió el motivo en la consola.
  fps.textContent = 'Sin WebGL 2: la escena no se puede dibujar';
  for (const control of [...facesButtons.map((item) => item.control), batchedButton, loseButton])
    control.disabled = true;
}
if (renderer) start(renderer);
