// Addresses of the pictures and sounds. This package is their only home: import from here, never by path.
// A bundler gives each file a new name that changes with its content, so ask here instead of guessing.
const art = import.meta.glob<string>('../art/*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
});
const audio = import.meta.glob<string>('../audio/*.mp3', {
  eager: true,
  query: '?url',
  import: 'default',
});

function get(files: Record<string, string>, path: string): string {
  const url = files[path];
  if (!url) {
    throw new Error(`packages/assets has no ${path.slice(3)}`);
  }
  return url;
}

/** The painting of the title screen, or of a faction by its id. */
export const painting = (name: string): string => get(art, `../art/${name}.jpg`);

/** A tune ("town1") or one take of a sound effect ("clash3"). */
export const sound = (name: string): string => get(audio, `../audio/${name}.mp3`);
