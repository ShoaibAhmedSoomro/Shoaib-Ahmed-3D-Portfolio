let lastByte = 0; // shared, so on a slow line a file waiting behind the others is not called stuck

/** Downloads a file, starting again if the connection fails or goes quiet for `quiet` ms. */
export async function fetchFile(url: string, quiet = 8000, tries = 4): Promise<Blob> {
  const stop = new AbortController();
  lastByte = Date.now();
  const watch = setInterval(() => Date.now() - lastByte > quiet && stop.abort(), quiet / 8);
  try {
    // A retry skips the browser's cache, which may still hold the stuck copy.
    const response = await fetch(url, { signal: stop.signal, cache: tries < 4 ? "reload" : "default" });
    if (!response.ok || !response.body) throw new Error(`${url}: ${response.status}`);
    const parts: BlobPart[] = [];
    const reader = response.body.getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      lastByte = Date.now();
      parts.push(part.value as BlobPart);
    }
    return new Blob(parts, { type: response.headers.get("content-type") ?? "" });
  } catch (error) {
    if (tries <= 1) throw error;
  } finally {
    clearInterval(watch);
  }
  await new Promise((resolve) => setTimeout(resolve, quiet / 8));
  return fetchFile(url, quiet, tries - 1);
}

export async function fetchImage(url: string) {
  const local = URL.createObjectURL(await fetchFile(url));
  const image = new Image();
  image.src = local;
  await image.decode().finally(() => URL.revokeObjectURL(local));
  return image;
}
