import {
  ViroAmbientLight,
  ViroARImageMarker,
  ViroARScene,
  ViroARSceneNavigator,
  Viro3DObject,
  ViroARTrackingTargets,
  ViroBox,
  ViroDirectionalLight,
  ViroMaterials,
  ViroNode,
  ViroQuad,
  ViroSphere,
} from "@reactvision/react-viro";
import { File, Paths } from "expo-file-system";
import { useEffect, useState } from "react";
import { PermissionsAndroid, Platform, StyleSheet } from "react-native";

import type { Vector3 } from "@/utils/vector3";
import { ScreenMessage } from "@/components/ScreenMessage";
import { palette } from "@/theme";

import { MODEL_SIZE, trackShapeToObj, type TrackShape } from "./trackShape";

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

/** The base is wider than the model and has to cover the whole marker, or the code shows past its edge. */
const BASE_SIZE = MODEL_SIZE * 1.1;
/** The base floats this far above the paper and the track this far above the base, so they don't flicker. */
const LIFT = 0.001;

const PIN_WIDTH = 0.004;
const PIN_HEIGHT = 0.085;
const PIN_HEAD_RADIUS = 0.013;
const FAVOURITE_SCALE = 1.8;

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
  arBase: { diffuseColor: palette.black, lightingModel: "Constant" },
  arTrack: { diffuseColor: palette.arTrack, lightingModel: "Lambert" },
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

/** A thin post standing on the track with a ball in the team's colour on top. */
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
      <ViroAmbientLight color={palette.white} intensity={400} />
      <ViroDirectionalLight color={palette.white} intensity={700} direction={[-0.4, -1, -0.3]} />
      <ViroARImageMarker target="trackMarker" onAnchorFound={onAnchor} onAnchorUpdated={onAnchor} />
      {/* A direct child of the scene is anchored in the room, which keeps it steady and in place
          when the marker leaves the view. The marker only supplies the pose. */}
      {placement ? (
        <ViroNode position={placement.position} rotation={placement.rotation}>
          {/* The model is built z-up; the marker's y axis points out of the paper. */}
          <ViroNode rotation={[-90, 0, 0]}>
            <ViroQuad position={[0, 0, LIFT]} width={BASE_SIZE} height={BASE_SIZE} materials={["arBase"]} />
            <ViroNode position={[0, 0, 2 * LIFT]}>
              <Viro3DObject source={{ uri: trackUri }} type="OBJ" materials={["arTrack"]} />
              {cars.map((car) => (
                <Pin key={car.number} car={car} />
              ))}
            </ViroNode>
          </ViroNode>
        </ViroNode>
      ) : null}
    </ViroARScene>
  );
}

/**
 * The track as a model file in the cache directory, or null while it's being written. The scene loads
 * the track from a file because ViroReact gives geometry passed as arrays (`ViroGeometry`) an empty
 * bounding box, and then stops drawing it as soon as its origin, the marker, leaves the view.
 */
function useTrackFile(shape: TrackShape) {
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // A new name each time: the renderer doesn't reload a file it has already loaded.
    const file = new File(Paths.cache, `ar-track-${Date.now()}.obj`);
    file.write(trackShapeToObj(shape)).then(
      () => {
        if (!cancelled) setUri(file.uri);
      },
      () => {},
    );
    return () => {
      cancelled = true;
      setUri(null);
      if (file.exists) file.delete();
    };
  }, [shape]);

  return uri;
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
