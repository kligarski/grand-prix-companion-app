import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { useEffect, useLayoutEffect, useRef } from "react";
import { PixelRatio, type LayoutChangeEvent, type StyleProp, type ViewStyle } from "react-native";
import * as THREE from "three";

import { palette } from "@/theme";
import type { Vector3 } from "@/utils/vector3";

import {
  FAVOURITE_SCALE,
  LABEL_BASELINE,
  labelFontSize,
  PIN_HEAD_RADIUS,
  PIN_HEIGHT,
  PIN_WIDTH,
  type CarPin,
} from "./carPins";
import { HALO_DEPTH, haloGeometry, textGeometry } from "./text3d";
import { MODEL_SIZE, type TrackShape } from "./trackShape";

// The track model on screen, drawn with three.js in an expo-gl view. It is the same model and the
// same car pins as in AR, without the base under it. Unlike ViroReact, several of these can be on
// screen at once, and they draw on the Android emulator too.

/** Where the camera looks at the model from. Angles in degrees. */
export type Orbit = {
  /** Turn around the model, anticlockwise seen from above. 0 looks at the model from its bottom edge. */
  azimuth: number;
  /** Height above the table: 0 looks from the side, 90 straight down. */
  elevation: number;
  /** 1 fits the whole model in the view; more is closer. */
  zoom: number;
};

/** The model seen from above at a slant, like it lies on a table in front of you. */
export const DEFAULT_ORBIT: Orbit = { azimuth: 0, elevation: 50, zoom: 1 };

const FIELD_OF_VIEW = 35;
/** How far the model reaches from its centre: the half-diagonal of its square. */
const FIT_RADIUS = (MODEL_SIZE / 2) * Math.SQRT2;
/** How long a car glides to its new position. The next one comes sooner, so it doesn't stop on the way. */
const GLIDE_MS = 750;
/** Waiting longer than this for the GL thread means it hasn't finished the frame before yet. */
const GL_BEHIND_MS = 4;
/** However slow the GL thread, the view draws at least this often while something moves. */
const MAX_FRAME_INTERVAL_MS = 250;
/** How much sooner the next frame can come each time the GL thread was ready for it. */
const INTERVAL_STEP_MS = 1;
const INTERVAL_DECAY = 0.9;

type Props = {
  shape: TrackShape;
  cars?: CarPin[];
  orbit?: Orbit;
  /** What is behind the model. */
  background: string;
  /**
   * How much of the view's height, from the bottom, something else covers (0–1). The model fits and
   * centres in the rest, and the view itself keeps its size, so this can change every frame.
   */
  coveredBottom?: number;
  /** The same from the top. */
  coveredTop?: number;
  /**
   * Draws nothing while set, and doesn't set up a new context either: the view keeps showing its last
   * frame. For a view that is out of sight, e.g. under another screen, where drawing would only cost
   * frames, and starting over on a new context would show an empty frame while a screen slides over.
   */
  paused?: boolean;
  style?: StyleProp<ViewStyle>;
};

const NO_CARS: CarPin[] = [];

/** The cars gliding from where they were to where the latest positions put them. Times in ms. */
type Glide = { start: number; duration: number };

/** When frames are drawn. Times in ms. */
type Frames = {
  /** The animation frame the next one is drawn in, or 0. */
  request: number;
  /** When the last one was drawn. */
  last: number;
  /** How long after the last one the next one can come: as often as the GL thread keeps up with. */
  interval: number;
};

type Pin = {
  group: THREE.Group;
  head: THREE.Mesh;
  /** The driver's code above the head, with its halo; turned to face the camera every frame. */
  label: THREE.Group;
  code: THREE.Mesh;
  halo: THREE.Mesh;
  from: THREE.Vector3;
  to: THREE.Vector3;
};

type Size = { width: number; height: number };

type World = {
  gl: ExpoWebGLRenderingContext;
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  track: THREE.Mesh;
  pins: Map<string, Pin>;
  /** Behind the codes, in the view's background colour. */
  haloMaterial: THREE.MeshBasicMaterial;
};

const postGeometry = new THREE.BoxGeometry(PIN_WIDTH, PIN_WIDTH, PIN_HEIGHT).translate(0, 0, PIN_HEIGHT / 2);
const headGeometry = new THREE.SphereGeometry(PIN_HEAD_RADIUS, 12, 12).translate(0, 0, PIN_HEIGHT + PIN_HEAD_RADIUS);
const postMaterial = new THREE.MeshBasicMaterial({ color: palette.white });
const trackMaterial = new THREE.MeshLambertMaterial({ color: palette.arTrack });
/** One per team colour, shared by every view. Lit evenly, like the pins in AR. */
const headMaterials = new Map<string, THREE.MeshBasicMaterial>();
function headMaterial(colour: string) {
  let material = headMaterials.get(colour);
  if (!material) {
    material = new THREE.MeshBasicMaterial({ color: `#${colour}` });
    headMaterials.set(colour, material);
  }
  return material;
}

/**
 * One pair per driver code, shared by every view: the code in the display font with its baseline above
 * the head, and its halo.
 */
const labelGeometries = new Map<string, { code: THREE.BufferGeometry; halo: THREE.BufferGeometry }>();
function labelGeometry(code: string) {
  let geometry = labelGeometries.get(code);
  if (!geometry) {
    const size = labelFontSize(code);
    geometry = {
      code: textGeometry(code, size).translate(0, LABEL_BASELINE, 0),
      halo: haloGeometry(code, size).translate(0, LABEL_BASELINE, -HALO_DEPTH),
    };
    labelGeometries.set(code, geometry);
  }
  return geometry;
}

function trackGeometry({ vertices, normals, triangleIndices }: TrackShape) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices.flat(), 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals.flat(), 3));
  geometry.setIndex(triangleIndices.flat());
  return geometry;
}

/** three.js wants a canvas; expo-gl has only the context. This is the part of a canvas it reads. */
function canvasFor(gl: ExpoWebGLRenderingContext) {
  return {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    style: {},
    addEventListener: () => {},
    removeEventListener: () => {},
    clientWidth: gl.drawingBufferWidth,
    clientHeight: gl.drawingBufferHeight,
    getContext: () => gl,
  } as unknown as HTMLCanvasElement;
}

function createWorld(gl: ExpoWebGLRenderingContext, shape: TrackShape): World {
  // expo-gl logs a warning for every texture setting it doesn't support; the model has no textures.
  const pixelStorei = gl.pixelStorei.bind(gl);
  gl.pixelStorei = (name: number, value: number | boolean) => {
    if (name === gl.UNPACK_FLIP_Y_WEBGL || name === gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL) return;
    pixelStorei(name, value);
  };

  const renderer = new THREE.WebGLRenderer({
    canvas: canvasFor(gl),
    // The context comes from expo-gl, so this doesn't change it; see `msaaSamples` on the view.
    context: gl,
  });
  renderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  // Even light from everywhere, and one from above that shades the walls, as in AR.
  scene.add(new THREE.AmbientLight(palette.white, 1.6));
  const sun = new THREE.DirectionalLight(palette.white, 2.4);
  sun.position.set(0.4, -0.3, 1);
  scene.add(sun);

  const track = new THREE.Mesh(trackGeometry(shape), trackMaterial);
  scene.add(track);

  const camera = new THREE.PerspectiveCamera(FIELD_OF_VIEW, 1, 0.01, 20);
  // The model is built z-up.
  camera.up.set(0, 0, 1);

  return { gl, renderer, scene, camera, track, pins: new Map(), haloMaterial: new THREE.MeshBasicMaterial() };
}

function placeCamera(
  { camera }: World,
  { width, height }: Size,
  { azimuth, elevation, zoom }: Orbit,
  coveredTop: number,
  coveredBottom: number,
) {
  // The camera frames the uncovered part; the view shows that and, around it, the covered parts.
  const shownHeight = Math.max(1, height * (1 - coveredTop - coveredBottom));
  camera.aspect = width / shownHeight;
  camera.setViewOffset(width, shownHeight, 0, -height * coveredTop, width, height);
  const turn = THREE.MathUtils.degToRad(azimuth);
  const tilt = THREE.MathUtils.degToRad(elevation);
  // Far enough for the model to fit both ways. Seen at a slant it looks flatter, so it needs less of
  // the height the lower the camera is.
  const vertical = THREE.MathUtils.degToRad(FIELD_OF_VIEW);
  const horizontal = 2 * Math.atan(Math.tan(vertical / 2) * camera.aspect);
  const fitWidth = FIT_RADIUS / Math.tan(horizontal / 2);
  const fitHeight = (FIT_RADIUS * Math.sin(tilt)) / Math.tan(vertical / 2);
  const distance = Math.max(fitWidth, fitHeight) / zoom;
  camera.position.set(
    distance * Math.cos(tilt) * Math.sin(turn),
    -distance * Math.cos(tilt) * Math.cos(turn),
    distance * Math.sin(tilt),
  );
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
}

/** Adds, moves and removes pins to match `cars`; a moved pin glides from where it is now. */
function updatePins({ scene, pins, haloMaterial }: World, cars: CarPin[]) {
  const seen = new Set<string>();
  for (const car of cars) {
    seen.add(car.number);
    const target = new THREE.Vector3(...(car.position satisfies Vector3));
    let pin = pins.get(car.number);
    if (!pin) {
      const group = new THREE.Group();
      const head = new THREE.Mesh(headGeometry);
      const code = new THREE.Mesh();
      const halo = new THREE.Mesh(undefined, haloMaterial);
      // Turns around the head's centre, so the code stays right above the head whichever way it's seen from.
      const label = new THREE.Group().add(halo, code);
      label.position.set(0, 0, PIN_HEIGHT + PIN_HEAD_RADIUS);
      group.add(new THREE.Mesh(postGeometry, postMaterial), head, label);
      group.position.copy(target);
      scene.add(group);
      pin = { group, head, label, code, halo, from: target.clone(), to: target };
      pins.set(car.number, pin);
    } else {
      pin.from.copy(pin.group.position);
      pin.to = target;
    }
    pin.head.material = headMaterial(car.colour);
    const geometry = labelGeometry(car.code);
    pin.code.material = headMaterial(car.colour);
    pin.code.geometry = geometry.code;
    pin.halo.geometry = geometry.halo;
    pin.group.scale.setScalar(car.favourite ? FAVOURITE_SCALE : 1);
  }
  for (const [number, pin] of pins) {
    if (seen.has(number)) continue;
    scene.remove(pin.group);
    pins.delete(number);
  }
}

/**
 * Waits for the GL thread to finish what it was sent, and returns how long the next frame should
 * wait. JS hands frames to the GL thread without waiting for them, so a GL thread slower than the
 * frames come (on the iOS simulator a full-screen frame takes it up to ~90 ms) would fall further
 * and further behind; on iOS the view then shows no frame at all, and every call that reads from
 * GL stalls JS until the whole backlog is drawn. So frames come no faster than it draws them.
 */
function nextInterval(gl: ExpoWebGLRenderingContext, interval: number) {
  const start = performance.now();
  // Any call that returns a value waits for the GL thread to catch up.
  gl.getError();
  const waited = performance.now() - start;
  return waited > GL_BEHIND_MS
    ? Math.min(MAX_FRAME_INTERVAL_MS, interval + waited)
    : Math.max(0, interval * INTERVAL_DECAY - INTERVAL_STEP_MS);
}

function draw(world: World, { width, height }: Size, background: string) {
  const { gl, renderer, scene, camera, pins, haloMaterial } = world;
  haloMaterial.color.set(background);
  // The pins don't turn, so a label turned like the camera faces it, upright on screen.
  for (const pin of pins.values()) pin.label.quaternion.copy(camera.quaternion);
  renderer.setSize(width, height, false);
  renderer.setClearColor(background, 1);
  renderer.render(scene, camera);
  gl.endFrameEXP();
}

/**
 * The track as a 3D model with the cars on it. It draws a frame only when something changes, so a
 * view that isn't being moved costs nothing.
 */
export function TrackView({
  shape,
  cars = NO_CARS,
  orbit = DEFAULT_ORBIT,
  background,
  coveredBottom = 0,
  coveredTop = 0,
  paused = false,
  style,
}: Props) {
  const world = useRef<World | null>(null);
  /** The latest context; the world is built in it once not paused. */
  const context = useRef<ExpoWebGLRenderingContext | null>(null);
  const size = useRef<Size | null>(null);
  const glide = useRef<Glide>({ start: 0, duration: 0 });
  const frames = useRef<Frames>({ request: 0, last: 0, interval: 0 });
  // The latest props, for the context callback, which comes after the render it was made in.
  const latest = useRef({ shape, cars, orbit, background, coveredTop, coveredBottom, paused });
  useLayoutEffect(() => {
    latest.current = { shape, cars, orbit, background, coveredTop, coveredBottom, paused };
  });

  /** `now` is the animation frame's time, from `performance.now()`. */
  const drawFrame = (now: number) => {
    const pacing = frames.current;
    pacing.request = 0;
    const current = world.current;
    if (!current || !size.current || latest.current.paused) return;
    if (now - pacing.last < pacing.interval) {
      requestFrame();
      return;
    }
    pacing.interval = nextInterval(current.gl, pacing.interval);
    pacing.last = now;

    const { start, duration } = glide.current;
    // The frame's time can be a little before the glide's start, which is set after the frame began.
    const progress = duration > 0 ? Math.min(1, Math.max(0, (now - start) / duration)) : 1;
    for (const pin of current.pins.values()) pin.group.position.lerpVectors(pin.from, pin.to, progress);
    const { orbit, coveredTop, coveredBottom } = latest.current;
    placeCamera(current, size.current, orbit, coveredTop, coveredBottom);
    draw(current, size.current, latest.current.background);
    if (progress < 1) requestFrame();
  };

  /** Draws on the next animation frame, once however many times it's asked for before then. */
  const requestFrame = () => {
    if (frames.current.request) return;
    frames.current.request = requestAnimationFrame(drawFrame);
  };

  const onLayout = ({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    size.current = {
      width: PixelRatio.getPixelSizeForLayoutSize(layout.width),
      height: PixelRatio.getPixelSizeForLayoutSize(layout.height),
    };
    requestFrame();
  };

  const cancelFrame = () => {
    cancelAnimationFrame(frames.current.request);
    frames.current.request = 0;
  };

  // Called again with a new context when the view's surface comes back, e.g. after a screen on top
  // of it closes. The old context is gone by then, so the old world is just let go.
  const onContextCreate = (gl: ExpoWebGLRenderingContext) => {
    context.current = gl;
    world.current = null;
    build();
  };

  const build = () => {
    const gl = context.current;
    if (!gl || world.current || latest.current.paused) return;
    // The context can be gone again by the time it gets here, e.g. when a list scrolls a view out of
    // sight quickly, and then answers nothing. The view is going away, or gets a new context.
    if (!gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)) {
      context.current = null;
      return;
    }
    world.current = createWorld(gl, latest.current.shape);
    updatePins(world.current, latest.current.cars);
    requestFrame();
  };

  // Back from a pause, the cars jump to where they are now and the view draws again.
  useEffect(() => {
    if (paused) return cancelFrame();
    if (!world.current) return build();
    updatePins(world.current, latest.current.cars);
    glide.current.duration = 0;
    requestFrame();
    // Only a change of `paused` matters here; the rest is read from `latest`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paused]);

  useEffect(() => {
    const current = world.current;
    if (!current) return;
    current.track.geometry.dispose();
    current.track.geometry = trackGeometry(shape);
    requestFrame();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape]);

  useEffect(() => {
    const current = world.current;
    if (!current || paused) return;
    glide.current = { start: performance.now(), duration: GLIDE_MS };
    updatePins(current, cars);
    requestFrame();
    // A pause is handled above; its end mustn't restart the glide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cars]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(requestFrame, [orbit, background, coveredTop, coveredBottom]);

  useEffect(
    () => () => {
      cancelFrame();
      world.current?.track.geometry.dispose();
      world.current?.haloMaterial.dispose();
      world.current?.renderer.dispose();
      world.current = null;
    },
    [],
  );

  return (
    <GLView
      style={style}
      onContextCreate={onContextCreate}
      onLayout={onLayout}
      // No antialiasing, as on Android, where expo-gl has none. On iOS it's 4× by default, which
      // makes each frame several times as slow to draw.
      msaaSamples={0}
    />
  );
}
