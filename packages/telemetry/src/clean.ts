// Takes private things out of texts that come from errors.

const MOST = 600;

/** Browsers quote what they could not read in the message, which may be someone's chat. */
const QUOTED_JSON = /^(.*?JSON[^"']*|Unexpected token.*?),? ["'].*$/s;

export function cleanText(text: string): string {
  return (
    text
      .replace(QUOTED_JSON, (whole, start: string) => (/JSON/.test(whole) ? start : whole))
      // room codes in addresses
      .replace(/([?&](?:room|join|key)=)[^&\s"'#]+/gi, '$1…')
      // the address of the server, which may be someone's own computer
      .replace(/\b(?:https?|wss?):\/\/[^/\s"')]+/gi, '')
      .replace(/file:\/\/\S*\//g, '')
      .slice(0, MOST)
  );
}

/** The file of a stack frame without the server it came from or the folders around it. */
export function cleanFile(file: string): string {
  const at = /\/(assets|apps|packages|node_modules)\/[^?#]*/.exec(file);
  return `app:///${(at ? at[0] : (file.split(/[?#]/)[0].split(/[\\/]/).at(-1) ?? '')).replace(/^\//, '')}`;
}

/** Whatever was thrown, as an Error. Only its message is kept when it was not one. */
export function toError(e: unknown): Error {
  if (e instanceof Error) {
    return e;
  }
  if (typeof e === 'object' && e !== null && 'message' in e && typeof e.message === 'string') {
    return new Error(e.message);
  }
  return new Error(
    typeof e === 'string' ? e : `Something other than an error was thrown: ${typeof e}`,
  );
}
