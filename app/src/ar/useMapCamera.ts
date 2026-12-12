import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  useCompetingGestures,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";

import { DEFAULT_ORBIT, type Orbit } from "./TrackView";

/** Degrees the model turns per point dragged. */
const DEGREES_PER_POINT = 0.4;
const MIN_ELEVATION = 10;
const MAX_ELEVATION = 90;
const MIN_ZOOM = 0.8;
const MAX_ZOOM = 6;
/** Opened, the map comes a little closer. */
const OPEN_ZOOM = 1.25;
const MOVE_MS = 320;
/** A tap is a touch that moves less than this many points; without a limit a short drag counts too. */
const TAP_MAX_DISTANCE = 10;

type Camera = { orbit: Orbit; coveredBottom: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
const mix = (from: number, to: number, t: number) => from + (to - from) * t;
/** The same direction, within half a turn of 0, so turning back home takes the short way round. */
const nearTurn = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/**
 * Where the camera looks at the live map from, and the gestures that move it. Closed, the map sits in
 * the space above the sheet (`coveredBottom` of the view) and only a tap does anything: it calls
 * `onTap`. Open, the map has the whole view and comes a little closer; drag turns and tips it,
 * pinch zooms, and a tap calls `onTap` again. The camera glides between the two.
 */
export function useMapCamera({
  open,
  coveredBottom,
  onTap,
}: {
  open: boolean;
  coveredBottom: number;
  onTap: () => void;
}) {
  const [camera, setCamera] = useState<Camera>({ orbit: DEFAULT_ORBIT, coveredBottom });
  const frame = useRef(0);
  const moved = useRef(false);
  // Where the camera is now, for the glide to start from.
  const current = useRef(camera);
  useLayoutEffect(() => {
    current.current = camera;
  });

  useEffect(() => {
    if (!open && !moved.current) return;
    moved.current = true;
    const from = { ...current.current, orbit: { ...current.current.orbit } };
    from.orbit.azimuth = nearTurn(from.orbit.azimuth);
    const to: Camera = open
      ? { orbit: { ...DEFAULT_ORBIT, zoom: OPEN_ZOOM }, coveredBottom: 0 }
      : { orbit: DEFAULT_ORBIT, coveredBottom };
    const start = Date.now();
    const step = () => {
      const t = easeInOut(Math.min(1, (Date.now() - start) / MOVE_MS));
      setCamera({
        orbit: {
          azimuth: mix(from.orbit.azimuth, to.orbit.azimuth, t),
          elevation: mix(from.orbit.elevation, to.orbit.elevation, t),
          zoom: mix(from.orbit.zoom, to.orbit.zoom, t),
        },
        coveredBottom: mix(from.coveredBottom, to.coveredBottom, t),
      });
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    cancelAnimationFrame(frame.current);
    step();
    return () => cancelAnimationFrame(frame.current);
  }, [open, coveredBottom]);

  /** A gesture takes over from the glide. */
  const move = (change: (orbit: Orbit) => Orbit) => {
    cancelAnimationFrame(frame.current);
    setCamera((camera) => ({ ...camera, orbit: change(camera.orbit) }));
  };

  const pan = usePanGesture({
    runOnJS: true,
    enabled: open,
    onUpdate: ({ changeX, changeY }) =>
      move((orbit) => ({
        ...orbit,
        azimuth: orbit.azimuth - changeX * DEGREES_PER_POINT,
        elevation: clamp(orbit.elevation + changeY * DEGREES_PER_POINT, MIN_ELEVATION, MAX_ELEVATION),
      })),
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    enabled: open,
    onUpdate: ({ scaleChange }) =>
      move((orbit) => ({ ...orbit, zoom: clamp(orbit.zoom * scaleChange, MIN_ZOOM, MAX_ZOOM) })),
  });
  const tap = useTapGesture({
    runOnJS: true,
    maxDistance: TAP_MAX_DISTANCE,
    onDeactivate: ({ canceled }) => {
      if (!canceled) onTap();
    },
  });

  // Turning and zooming go together; once either starts, the touch is no longer a tap.
  const move3d = useSimultaneousGestures(pan, pinch);
  return { ...camera, gesture: useCompetingGestures(move3d, tap) };
}
