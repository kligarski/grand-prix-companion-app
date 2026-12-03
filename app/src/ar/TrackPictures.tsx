import { createContext, use, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Directory, File, Paths } from "expo-file-system";
import { StyleSheet, View } from "react-native";
import { captureRef } from "react-native-view-shot";

import type { Circuit } from "@/api/protocol";

import { circuitFingerprint } from "./circuits";
import { TrackPreview } from "./TrackPreview";
import type { TrackShape } from "./trackShape";

// Pictures of track models for a list. ViroReact can only draw one 3D view at a time, so the models
// take turns in a single view that sits out of sight behind the screen's content, and each is kept as
// a picture taken of it there. The pictures are files in the cache directory, so a model is only drawn
// the first time it is needed, or again after its circuit's data or the look of the model has changed.

/** The picture's shape; the list shows it at this ratio too. */
export const PICTURE_ASPECT = 4 / 3;
const STUDIO_WIDTH = 360;
/** After the model is loaded the renderer needs a few frames to draw it. */
const DRAW_MS = 400;
/** A model that hasn't loaded by now is given up on, so the rest still get their turn. */
const GIVE_UP_MS = 8000;

/** Part of every picture's file name. Raise it when the model is drawn differently, to retake them all. */
const LOOK_VERSION = 1;

const PICTURES = new Directory(Paths.cache, "track-pictures");

/** `id` is the track's; `key` names the picture of this version of it. */
type Job = { id: string; key: string; shape: TrackShape };
type Pictures = {
  /** Picture files by key; null for a track whose picture couldn't be taken. */
  taken: Record<string, string | null>;
  request: (job: Job) => void;
};

const PicturesContext = createContext<Pictures | null>(null);

/** What has been looked up or taken since the app started, so the files aren't checked on every render. */
const takenBefore: Record<string, string | null> = {};

const pictureKey = (id: string, circuit: Circuit) => `${id}.${LOOK_VERSION}.${circuitFingerprint(circuit)}`;
const pictureFile = (key: string) => new File(PICTURES, `${key}.png`);

/** Moves a new picture into the cache and throws away the track's older ones. */
async function keep(job: Job, takenUri: string): Promise<string> {
  if (!PICTURES.exists) PICTURES.create({ intermediates: true });
  for (const entry of PICTURES.list()) {
    if (entry instanceof File && entry.name.startsWith(`${job.id}.`)) entry.delete();
  }
  const file = pictureFile(job.key);
  await new File(takenUri).move(file);
  return file.uri;
}

/** Wraps a screen that shows track pictures. Its children must cover it: the studio is underneath. */
export function TrackPicturesProvider({ children }: { children: ReactNode }) {
  const [taken, setTaken] = useState(takenBefore);
  const [queue, setQueue] = useState<Job[]>([]);
  const studio = useRef<ComponentRef<typeof View>>(null);
  const current = queue[0];

  const finish = (key: string, uri: string | null) => {
    takenBefore[key] = uri;
    setTaken({ ...takenBefore });
    setQueue((jobs) => jobs.filter((job) => job.key !== key));
  };

  const request = (job: Job) => {
    if (job.key in takenBefore) return;
    // Kept from an earlier visit: no need to draw the model.
    const kept = pictureFile(job.key);
    if (kept.exists) return finish(job.key, kept.uri);
    setQueue((jobs) => (jobs.some((queued) => queued.key === job.key) ? jobs : [...jobs, job]));
  };

  const currentKey = current?.key;
  useEffect(() => {
    if (!currentKey) return;
    const timeout = setTimeout(() => finish(currentKey, null), GIVE_UP_MS);
    return () => clearTimeout(timeout);
  }, [currentKey]);

  const onLoad = (shape: TrackShape) => {
    const job = current;
    if (!job || job.shape !== shape) return;
    setTimeout(() => {
      captureRef(studio, { format: "png", result: "tmpfile" })
        .then((uri) => keep(job, uri))
        .then(
          (uri) => finish(job.key, uri),
          () => finish(job.key, null),
        );
    }, DRAW_MS);
  };

  return (
    <PicturesContext value={{ taken, request }}>
      <View ref={studio} collapsable={false} style={styles.studio} pointerEvents="none">
        <TrackPreview shape={current?.shape ?? null} onLoad={onLoad} />
      </View>
      {children}
    </PicturesContext>
  );
}

/**
 * The picture of a track's model: a file uri, null if it couldn't be taken, undefined while it is
 * waiting for its turn or the track hasn't loaded yet.
 */
export function useTrackPicture(
  id: string,
  circuit: Circuit | null,
  shape: TrackShape | null,
): string | null | undefined {
  const pictures = use(PicturesContext);
  if (!pictures) throw new Error("useTrackPicture must be used inside <TrackPicturesProvider>");
  const { taken, request } = pictures;
  const key = circuit ? pictureKey(id, circuit) : null;

  useEffect(() => {
    if (key && shape) request({ id, key, shape });
    // `request` is new on every render of the provider; asking once per picture is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, key, shape]);

  return key ? taken[key] : undefined;
}

const styles = StyleSheet.create({
  studio: {
    position: "absolute",
    top: 0,
    left: 0,
    width: STUDIO_WIDTH,
    aspectRatio: PICTURE_ASPECT,
  },
});
