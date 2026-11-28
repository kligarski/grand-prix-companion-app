import { Viro3DSceneNavigator, ViroNode, ViroScene, ViroSkyBox } from "@reactvision/react-viro";
import { StyleSheet } from "react-native";

import { palette } from "@/theme";

import { TrackLights, TrackModel, useTrackFile } from "./TrackModel";
import type { TrackShape } from "./trackShape";

export type TrackPreviewProps = {
  /** The track to show, or null for an empty scene. */
  shape: TrackShape | null;
  /** Called with the shape once its model has been loaded into the scene. */
  onLoad?: (shape: TrackShape) => void;
};

/**
 * The scene's camera stays where it starts, at the origin looking along -z. The model is put in front
 * of it, far enough for the whole base to fit, and tipped up so it is seen from above.
 */
const MODEL_POSITION: [number, number, number] = [0, 0.03, -0.82];
const MODEL_TILT = 50;

type SceneProps = { trackUri: string | null; onLoad: () => void };

function Scene({ sceneNavigator }: { sceneNavigator: { viroAppProps: SceneProps } }) {
  const { trackUri, onLoad } = sceneNavigator.viroAppProps;
  return (
    <ViroScene>
      <ViroSkyBox color={palette.black} />
      <TrackLights />
      {trackUri ? (
        <ViroNode position={MODEL_POSITION} rotation={[MODEL_TILT, 0, 0]}>
          <TrackModel uri={trackUri} onLoad={onLoad} />
        </ViroNode>
      ) : null}
    </ViroScene>
  );
}

/**
 * The track as a 3D model in a view of its own, drawn the same way as on the marker in AR. ViroReact
 * draws nothing while more than one of these is on screen, so there can only be one at a time.
 */
export function TrackPreview({ shape, onLoad }: TrackPreviewProps) {
  const trackUri = useTrackFile(shape);
  return (
    <Viro3DSceneNavigator
      // The library types the scene as a class; it takes a function and gives it `sceneNavigator`.
      initialScene={{ scene: Scene as unknown as ViroScene }}
      viroAppProps={{ trackUri, onLoad: () => shape && onLoad?.(shape) } satisfies SceneProps}
      style={StyleSheet.absoluteFill}
    />
  );
}
