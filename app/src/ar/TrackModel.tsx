import {
  Viro3DObject,
  ViroAmbientLight,
  ViroDirectionalLight,
  ViroMaterials,
  ViroNode,
  ViroQuad,
} from "@reactvision/react-viro";
import { File, Paths } from "expo-file-system";
import { useEffect, useState, type ReactNode } from "react";

import { palette } from "@/theme";

import { MODEL_SIZE, trackShapeToObj, type TrackShape } from "./trackShape";

// How the track looks on the marker in AR. On screen it is drawn by `TrackView`, from the same shape.

/** The base is wider than the model. In AR it has to cover the whole marker, or the code shows past its edge. */
export const BASE_SIZE = MODEL_SIZE * 1.1;
/** The base floats this far above what it lies on and the track this far above the base, so they don't flicker. */
const LIFT = 0.001;

ViroMaterials.createMaterials({
  arBase: { diffuseColor: palette.black, lightingModel: "Constant" },
  arBaseUnderside: { diffuseTexture: require("../../assets/images/ar-base-underside.png"), lightingModel: "Constant" },
  arTrack: { diffuseColor: palette.arTrack, lightingModel: "Lambert" },
});

/**
 * The track as a model file in the cache directory, or null while it's being written. The track is
 * loaded from a file because ViroReact gives geometry passed as arrays (`ViroGeometry`) an empty
 * bounding box, and then stops drawing it as soon as its origin leaves the view.
 */
export function useTrackFile(shape: TrackShape | null) {
  const [uri, setUri] = useState<string | null>(null);

  useEffect(() => {
    if (!shape) return;
    let cancelled = false;
    // A new name each time: the renderer doesn't reload a file it has already loaded.
    const file = new File(Paths.cache, `ar-track-${Date.now()}-${Math.round(Math.random() * 1e9)}.obj`);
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

/** The light the track is seen in: even light from everywhere, and one from above that shades the walls. */
export function TrackLights() {
  return (
    <>
      <ViroAmbientLight color={palette.white} intensity={400} />
      <ViroDirectionalLight color={palette.white} intensity={700} direction={[-0.4, -1, -0.3]} />
    </>
  );
}

type Props = {
  /** The model file, from `useTrackFile`. */
  uri: string;
  /** Things standing on the track, such as car pins, in the model's own coordinates (z up). */
  children?: ReactNode;
  /** Called when the model file has been read and the track is about to be drawn. */
  onLoad?: () => void;
};

/**
 * The track on its black base, lying on the x-z plane of whatever it is put in, with y up. The model
 * itself is built z-up, which the turn corrects.
 */
export function TrackModel({ uri, children, onLoad }: Props) {
  return (
    <ViroNode rotation={[-90, 0, 0]}>
      <ViroQuad position={[0, 0, LIFT]} width={BASE_SIZE} height={BASE_SIZE} materials={["arBase"]} />
      <ViroQuad
        position={[0, 0, LIFT / 2]}
        rotation={[180, 0, 0]}
        width={BASE_SIZE}
        height={BASE_SIZE}
        materials={["arBaseUnderside"]}
      />
      <ViroNode position={[0, 0, 2 * LIFT]}>
        <Viro3DObject key={uri} source={{ uri }} type="OBJ" materials={["arTrack"]} onLoadEnd={onLoad} />
        {children}
      </ViroNode>
    </ViroNode>
  );
}
