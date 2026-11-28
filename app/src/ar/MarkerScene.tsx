import {
  ViroAmbientLight,
  ViroARImageMarker,
  ViroARScene,
  ViroARSceneNavigator,
  ViroARTrackingTargets,
  ViroMaterials,
  ViroNode,
  ViroQuad,
  ViroText,
} from "@reactvision/react-viro";
import { useEffect, useState } from "react";
import { PermissionsAndroid, Platform, StyleSheet } from "react-native";

import { ScreenMessage } from "@/components/ScreenMessage";
import { palette } from "@/theme";

/**
 * The printed width of the whole marker image, white border included, in metres. ARCore sizes and
 * places the content from this, so it has to match the print: 0.2 is the image across an A4 sheet.
 */
const MARKER_WIDTH = 0.2;

const PLATE_WIDTH = 0.3;
const PLATE_HEIGHT = 0.2;
/** Text is laid out at this scale: its font size is in units that are far too large in metres. */
const TEXT_SCALE = 0.2;
/** How far the text floats above the plate, so the two don't flicker through each other. */
const TEXT_LIFT = 0.002;

type Triple = [number, number, number];
type Placement = { position: Triple; rotation: Triple };
type Anchor = Placement & { trackingMethod?: string };

type Props = {
  /** Called once, when the marker is first seen and the content is placed. */
  onPlaced?: () => void;
};

ViroARTrackingTargets.createTargets({
  trackMarker: {
    source: require("../../assets/images/ar-marker.png"),
    orientation: "Up",
    physicalWidth: MARKER_WIDTH,
  },
});

ViroMaterials.createMaterials({
  arPlate: { diffuseColor: palette.black, lightingModel: "Constant" },
});

/**
 * The content lies in the node's x-y plane, turned so that plane is the marker's surface if the
 * marker's y axis points out of the paper (ARCore's convention for images). "TOP" is at the plate's
 * +y edge and "RIGHT" at its +x edge, so a photo of the screen shows how the marker's axes really lie.
 */
function Scene({ sceneNavigator }: { sceneNavigator: { viroAppProps: Props } }) {
  const { onPlaced } = sceneNavigator.viroAppProps;
  const [placement, setPlacement] = useState<Placement | null>(null);

  // The pose is only good while the image is in view. After it leaves, ARCore keeps reporting its
  // last known pose, which would drag the content along with any drift. iOS doesn't say which it is.
  const onAnchor = (anchor: Anchor) => {
    if (anchor.trackingMethod !== undefined && anchor.trackingMethod !== "tracking") return;
    if (!placement) onPlaced?.();
    setPlacement({ position: anchor.position, rotation: anchor.rotation });
  };

  return (
    <ViroARScene>
      <ViroAmbientLight color={palette.white} intensity={500} />
      <ViroARImageMarker target="trackMarker" onAnchorFound={onAnchor} onAnchorUpdated={onAnchor} />
      {/* A direct child of the scene is anchored in the room, which keeps it steady and in place
          when the marker leaves the view. The marker only supplies the pose. */}
      {placement ? (
        <ViroNode position={placement.position} rotation={placement.rotation}>
          <ViroNode rotation={[-90, 0, 0]}>
            <ViroQuad width={PLATE_WIDTH} height={PLATE_HEIGHT} materials={["arPlate"]} />
            <ViroText
              text="TOP"
              position={[0, PLATE_HEIGHT / 2 - 0.03, TEXT_LIFT]}
              width={PLATE_WIDTH / TEXT_SCALE}
              height={0.05 / TEXT_SCALE}
              scale={[TEXT_SCALE, TEXT_SCALE, TEXT_SCALE]}
              style={textStyles.label}
            />
            <ViroText
              text="Track in AR"
              position={[0, 0, TEXT_LIFT]}
              width={PLATE_WIDTH / TEXT_SCALE}
              height={0.05 / TEXT_SCALE}
              scale={[TEXT_SCALE, TEXT_SCALE, TEXT_SCALE]}
              style={textStyles.label}
            />
            <ViroText
              text="RIGHT"
              position={[PLATE_WIDTH / 2 - 0.03, 0, TEXT_LIFT]}
              rotation={[0, 0, -90]}
              width={PLATE_HEIGHT / TEXT_SCALE}
              height={0.05 / TEXT_SCALE}
              scale={[TEXT_SCALE, TEXT_SCALE, TEXT_SCALE]}
              style={textStyles.label}
            />
          </ViroNode>
        </ViroNode>
      ) : null}
    </ViroARScene>
  );
}

/**
 * The camera picture with the AR content on the printed marker. On Android it asks for the camera
 * first; on iOS the system asks when the AR view starts.
 */
export function MarkerScene({ onPlaced }: Props) {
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

  if (camera === "asking") return null;
  if (camera === "denied") {
    return <ScreenMessage message="AR needs the camera. Allow it for this app in the system settings." />;
  }
  return (
    <ViroARSceneNavigator
      autofocus
      // The library types the scene as a plain component; it gets `sceneNavigator` at runtime.
      initialScene={{ scene: Scene as unknown as () => React.JSX.Element }}
      viroAppProps={{ onPlaced } satisfies Props}
      style={StyleSheet.absoluteFill}
    />
  );
}

const textStyles = StyleSheet.create({
  label: {
    fontSize: 20,
    color: palette.white,
    textAlign: "center",
    textAlignVertical: "center",
  },
});
