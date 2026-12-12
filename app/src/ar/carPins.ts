import { useMemo } from "react";

import { useLive, useSessionData } from "@/api/LiveSessionProvider";
import { usePreferences } from "@/preferences/PreferencesProvider";
import type { Vector3 } from "@/utils/vector3";

import type { TrackShape } from "./trackShape";

// The cars on a track model, the same wherever the model is drawn: on the marker in AR and on the
// live timing screen.

/** A car on the model. */
export type CarPin = {
  /** The driver's number; identifies the pin. */
  number: string;
  /** Where the pin stands, from the shape's `place`. */
  position: Vector3;
  /** Team colour as hex without "#". */
  colour: string;
  favourite: boolean;
};

/** A pin is a thin post standing on the track with a ball in the team's colour on top. Sizes in metres of the model. */
export const PIN_WIDTH = 0.004;
export const PIN_HEIGHT = 0.085;
export const PIN_HEAD_RADIUS = 0.013;
/** The favourite driver's pin is this many times bigger. */
export const FAVOURITE_SCALE = 1.8;

/** The pins of the cars with a known position in the live session, placed on `shape`. */
export function useCarPins(shape: TrackShape): CarPin[] {
  const { session } = useSessionData();
  const { live } = useLive();
  const { favouriteDriverCode } = usePreferences();

  const positions = live?.positions;
  const drivers = session?.drivers;

  // The same array until a new frame of positions arrives, so a view can tell when the cars moved.
  return useMemo(
    () =>
      (drivers ?? []).flatMap((driver) => {
        const position = positions?.cars[driver.number];
        if (!position) return [];
        return {
          number: driver.number,
          position: shape.place(position),
          colour: driver.teamColour,
          favourite: driver.code === favouriteDriverCode,
        };
      }),
    [drivers, positions, shape, favouriteDriverCode],
  );
}
