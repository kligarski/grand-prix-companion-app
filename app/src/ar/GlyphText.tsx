import { Viro3DObject, ViroMaterials } from "@reactvision/react-viro";
import { Directory, File, Paths } from "expo-file-system";
import { useMemo } from "react";

import type { Vector3 } from "@/utils/vector3";

import glyphData from "./glyphs.json";
import { geometryToObj, HALO_DEPTH, haloGeometry, textGeometry } from "./text3d";

// Text in AR, in the app's display font. ViroReact draws text only in system fonts, so a line is a
// model built from the font (see `text3d`), written to a file the first time that text is needed.
// It is one model for the letters and one for their rim: every model is a view on Android, and each
// view there adds to the work of every change in the scene.

/** Changes with the glyphs, so an app update with other letters doesn't use the old files. */
const VERSION = (() => {
  const text = JSON.stringify(glyphData);
  let hash = 0;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
  return (hash >>> 0).toString(36);
})();

/** The file `name` with `contents`, written if it isn't there yet. */
function fileUri(name: string, contents: () => string) {
  const directory = new Directory(Paths.cache, `ar-text-${VERSION}`);
  directory.create({ idempotent: true, intermediates: true });
  const file = new File(directory, name);
  if (!file.exists) file.writeSync(contents());
  return file.uri;
}

/** The letters and the rim of `text`, at font size 1, its baseline on y = 0, centred on x = 0. */
function textFiles(text: string) {
  const name = Array.from(text, (character) => character.codePointAt(0)!.toString(16)).join("-");
  return {
    letters: fileUri(`${name}.obj`, () => geometryToObj(textGeometry(text, 1))),
    halo: fileUri(`${name}-halo.obj`, () => geometryToObj(haloGeometry(text, 1))),
  };
}

/** Materials are looked up by name, so each colour gets one the first time some text needs it. */
const textMaterials = new Set<string>();

/** The material for text in `colour` ("#RRGGBB"): lit evenly, seen from both sides. */
export function textMaterial(colour: string) {
  const name = `arText${colour}`;
  if (!textMaterials.has(name)) {
    ViroMaterials.createMaterials({ [name]: { diffuseColor: colour, lightingModel: "Constant", cullMode: "None" } });
    textMaterials.add(name);
  }
  return name;
}

type Props = {
  text: string;
  /** Font size, in metres: about the height of the letters with ascenders and descenders. */
  size: number;
  /** A material from `textMaterial`. */
  material: string;
  /** A material from `textMaterial` for a rim around the letters, which keeps them clear of what's behind. */
  halo: string;
  /** Where the middle of the baseline is, in the parent's coordinates (y up). */
  position: Vector3;
};

/** One centred line of text standing in the parent's x-y plane, facing +z. */
export function GlyphText({ text, size, material, halo, position }: Props) {
  const files = useMemo(() => textFiles(text), [text]);
  const scale: Vector3 = [size, size, size];
  const [x, y, z] = position;
  return (
    <>
      <Viro3DObject source={{ uri: files.letters }} type="OBJ" position={position} scale={scale} materials={[material]} />
      <Viro3DObject
        source={{ uri: files.halo }}
        type="OBJ"
        position={[x, y, z - HALO_DEPTH]}
        scale={scale}
        materials={[halo]}
      />
    </>
  );
}
