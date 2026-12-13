import { useMemo } from "react";

import { useLive, useSessionData } from "@/api/LiveSessionProvider";
import { usePreferences } from "@/preferences/PreferencesProvider";
import type { Vector3 } from "@/utils/vector3";

import { textWidth } from "./text3d";
import type { TrackShape } from "./trackShape";

// The cars on a track model, the same wherever the model is drawn: on the marker in AR and on the
// live timing screen.

/** A car on the model. */
export type CarPin = {
  /** The driver's number; identifies the pin. */
  number: string;
  /** Three-letter code, e.g. "VER", shown above the pin. */
  code: string;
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

/** The driver's code floats above the ball, this far above its top, facing the viewer. */
export const LABEL_GAP = 0.004;
/** The code is at most twice as wide as the ball. */
const LABEL_MAX_WIDTH = 2 * (2 * PIN_HEAD_RADIUS);
/** Font size of the code, unless that would make it wider than LABEL_MAX_WIDTH. */
const LABEL_FONT_SIZE = 0.031;
/** How far the code's baseline is above the ball's centre, in the direction that is up on screen. */
export const LABEL_BASELINE = PIN_HEAD_RADIUS + LABEL_GAP;

/** Font size of the label for `code`: as big as it can be, kept to LABEL_MAX_WIDTH. */
export function labelFontSize(code: string): number {
  const width = textWidth(code);
  return width > 0 ? Math.min(LABEL_FONT_SIZE, LABEL_MAX_WIDTH / width) : LABEL_FONT_SIZE;
}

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
          code: driver.code,
          position: shape.place(position),
          colour: driver.teamColour,
          favourite: driver.code === favouriteDriverCode,
        };
      }),
    [drivers, positions, shape, favouriteDriverCode],
  );
}
