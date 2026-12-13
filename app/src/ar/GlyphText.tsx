import { Viro3DObject, ViroMaterials } from "@reactvision/react-viro";
import { Directory, File, Paths } from "expo-file-system";
import { useEffect, useState } from "react";

import type { Vector3 } from "@/utils/vector3";

import glyphData from "./glyphs.json";
import { geometryToObj, HALO_DEPTH, haloGeometry, textGeometry, type TextAlign } from "./text3d";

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

type TextFiles = { letters: string; halo: string };

/** The files of each line of text asked for, by `key`. */
const written = new Map<string, TextFiles>();
const writing = new Map<string, Promise<TextFiles>>();

function key(text: string, align: TextAlign) {
  return `${align}-${Array.from(text, (character) => character.codePointAt(0)!.toString(16)).join("-")}`;
}

async function writeFile(directory: Directory, name: string, contents: () => string) {
  const file = new File(directory, name);
  if (!file.exists) await file.write(contents());
  return file.uri;
}

/** Writes `text` at font size 1, its baseline on y = 0, placed around x = 0 by `align`. */
async function writeTextFiles(text: string, align: TextAlign): Promise<TextFiles> {
  const directory = new Directory(Paths.cache, `ar-text-${VERSION}`);
  directory.create({ idempotent: true, intermediates: true });
  const name = key(text, align);
  const [letters, halo] = await Promise.all([
    writeFile(directory, `${name}.obj`, () => geometryToObj(textGeometry(text, 1, align))),
    writeFile(directory, `${name}-halo.obj`, () => geometryToObj(haloGeometry(text, 1, align))),
  ]);
  return { letters, halo };
}

/** The files of `text`, or null while they're being written. */
function useTextFiles(text: string, align: TextAlign) {
  const name = key(text, align);
  const [files, setFiles] = useState<{ name: string; files: TextFiles } | null>(null);
  const ready = written.get(name);

  useEffect(() => {
    if (ready) return;
    let cancelled = false;
    let promise = writing.get(name);
    if (!promise) {
      promise = writeTextFiles(text, align);
      writing.set(name, promise);
    }
    promise.then(
      (result) => {
        written.set(name, result);
        if (!cancelled) setFiles({ name, files: result });
      },
      () => {
        // Tried again the next time this text is needed.
        writing.delete(name);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [name, ready, text, align]);

  return ready ?? (files?.name === name ? files.files : null);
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
  halo?: string;
  /** Where the baseline starts, in the parent's coordinates (y up). */
  position?: Vector3;
  /** Where the line sits around `position`, across. */
  align?: TextAlign;
};

/** One line of text standing in the parent's x-y plane, facing +z. */
export function GlyphText({
  text,
  size,
  material,
  halo,
  position = [0, 0, 0],
  align = "left",
}: Props) {
  const files = useTextFiles(text, align);
  if (!files) return null;

  const scale: Vector3 = [size, size, size];
  const [x, y, z] = position;
  return (
    <>
      <Viro3DObject
        source={{ uri: files.letters }}
        type="OBJ"
        position={position}
        scale={scale}
        materials={[material]}
      />
      {halo ? (
        <Viro3DObject
          source={{ uri: files.halo }}
          type="OBJ"
          position={[x, y, z - HALO_DEPTH]}
          scale={scale}
          materials={[halo]}
        />
      ) : null}
    </>
  );
}
