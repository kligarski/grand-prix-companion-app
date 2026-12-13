import {
  ViroARImageMarker,
  ViroARScene,
  ViroARSceneNavigator,
  ViroARTrackingTargets,
  ViroBox,
  ViroMaterials,
  ViroNode,
  ViroSphere,
} from "@reactvision/react-viro";
import { useEffect, useState } from "react";
import { PermissionsAndroid, Platform, StyleSheet } from "react-native";

import type { Vector3 } from "@/utils/vector3";
import { ScreenMessage } from "@/components/ScreenMessage";
import { palette } from "@/theme";

import {
  FAVOURITE_SCALE,
  LABEL_BASELINE,
  labelFontSize,
  PIN_HEAD_RADIUS,
  PIN_HEIGHT,
  PIN_WIDTH,
  type CarPin,
} from "./carPins";
import { GlyphText, textMaterial } from "./GlyphText";
import { TrackLights, TrackModel, useTrackFile } from "./TrackModel";
import type { TrackShape } from "./trackShape";

export type MarkerSceneProps = {
  shape: TrackShape;
  cars: CarPin[];
  /** Called once, when the marker is first seen and the model is placed. */
  onPlaced?: () => void;
};

/**
 * The printed width of the whole marker image, white border included, in metres. ARCore sizes and
 * places the content from this, so it has to match the print: 0.2 is the image across an A4 sheet.
 */
const MARKER_WIDTH = 0.2;

type Placement = { position: Vector3; rotation: Vector3 };
type Anchor = Placement & { trackingMethod?: string };

ViroARTrackingTargets.createTargets({
  trackMarker: {
    source: require("../../assets/images/ar-marker.png"),
    orientation: "Up",
    physicalWidth: MARKER_WIDTH,
  },
});

ViroMaterials.createMaterials({
  arPin: { diffuseColor: palette.white, lightingModel: "Constant" },
});

/** Materials are looked up by name, so each team colour gets one the first time a car needs it. */
const teamMaterials = new Set<string>();
function teamMaterial(colour: string) {
  const name = `arCar${colour}`;
  if (!teamMaterials.has(name)) {
    ViroMaterials.createMaterials({ [name]: { diffuseColor: `#${colour}`, lightingModel: "Constant" } });
    teamMaterials.add(name);
  }
  return name;
}

/** A thin post standing on the track with a ball in the team's colour on top, and the driver's code above it. */
function Pin({ car }: { car: CarPin }) {
  const size = car.favourite ? FAVOURITE_SCALE : 1;
  return (
    // The model is z-up and Viro's shapes are y-up: the turn stands the post up.
    <ViroNode position={car.position} rotation={[90, 0, 0]} scale={[size, size, size]}>
      <ViroBox
        position={[0, PIN_HEIGHT / 2, 0]}
        width={PIN_WIDTH}
        height={PIN_HEIGHT}
        length={PIN_WIDTH}
        materials={["arPin"]}
      />
      <ViroSphere
        position={[0, PIN_HEIGHT + PIN_HEAD_RADIUS, 0]}
        radius={PIN_HEAD_RADIUS}
        widthSegmentCount={12}
        heightSegmentCount={12}
        materials={[teamMaterial(car.colour)]}
      />
      {/* Turns around the ball's centre to face the viewer, so the code stays right above the ball. */}
      <ViroNode position={[0, PIN_HEIGHT + PIN_HEAD_RADIUS, 0]} transformBehaviors={["billboard"]}>
        <GlyphText
          text={car.code}
          size={labelFontSize(car.code)}
          material={textMaterial(`#${car.colour}`)}
          halo={textMaterial(palette.black)}
          position={[0, LABEL_BASELINE, 0]}
          align="centre"
        />
      </ViroNode>
    </ViroNode>
  );
}

type SceneProps = Pick<MarkerSceneProps, "cars" | "onPlaced"> & { trackUri: string };

function Scene({ sceneNavigator }: { sceneNavigator: { viroAppProps: SceneProps } }) {
  const { trackUri, cars, onPlaced } = sceneNavigator.viroAppProps;
  const [placement, setPlacement] = useState<Placement | null>(null);

  // The pose is only good while the image is in view. After it leaves, ARCore keeps reporting its
  // last known pose, which would drag the model along with any drift. iOS doesn't say which it is.
  const onAnchor = (anchor: Anchor) => {
    if (anchor.trackingMethod !== undefined && anchor.trackingMethod !== "tracking") return;
    if (!placement) onPlaced?.();
    setPlacement({ position: anchor.position, rotation: anchor.rotation });
  };

  return (
    <ViroARScene>
      <TrackLights />
      <ViroARImageMarker target="trackMarker" onAnchorFound={onAnchor} onAnchorUpdated={onAnchor} />
      {/* A direct child of the scene is anchored in the room, which keeps it steady and in place
          when the marker leaves the view. The marker only supplies the pose. */}
      {placement ? (
        <ViroNode position={placement.position} rotation={placement.rotation}>
          <TrackModel uri={trackUri}>
            {cars.map((car) => (
              <Pin key={car.number} car={car} />
            ))}
          </TrackModel>
        </ViroNode>
      ) : null}
    </ViroARScene>
  );
}

/**
 * The camera picture with the track model on the printed marker. On Android it asks for the camera
 * first; on iOS the system asks when the AR view starts.
 */
export function MarkerScene({ shape, cars, onPlaced }: MarkerSceneProps) {
  const trackUri = useTrackFile(shape);
  const [camera, setCamera] = useState<"asking" | "granted" | "denied">(
    Platform.OS === "android" ? "asking" : "granted",
  );

  useEffect(() => {
    if (Platform.OS !== "android") return;
    let cancelled = false;
    PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.CAMERA).then(
      (result) => {
        if (!cancelled) setCamera(result === PermissionsAndroid.RESULTS.GRANTED ? "granted" : "denied");
      },
      () => {
        if (!cancelled) setCamera("denied");
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (camera === "asking" || !trackUri) return null;
  if (camera === "denied") {
    return <ScreenMessage message="AR needs the camera. Allow it for this app in the system settings." />;
  }
  return (
    <ViroARSceneNavigator
      autofocus
      // The library types the scene as a plain component; it gets `sceneNavigator` at runtime.
      initialScene={{ scene: Scene as unknown as () => React.JSX.Element }}
      viroAppProps={{ trackUri, cars, onPlaced } satisfies SceneProps}
      style={StyleSheet.absoluteFill}
    />
  );
}
