import { characterPortrait, islandName } from "../lib/islands.ts";
export type BodyBox = { x: number; y: number; width: number; height: number };
export const portraitBodyHeight = 18;
export function portraitLayout(
  width: number,
  height: number,
  body: BodyBox | null,
) {
  const valid =
    body &&
    body.width > 0 &&
    body.height > 0 &&
    body.x >= 0 &&
    body.y >= 0 &&
    body.x + body.width <= width &&
    body.y + body.height <= height;
  const box = valid ? body : { x: 0, y: 0, width, height };
  // One small body scale for every resident. Keep all original pixels and let
  // decorations extend outside the anchor instead of shrinking individual bodies.
  const scale = portraitBodyHeight / Math.max(1, box.height);
  return {
    width: width * scale,
    height: height * scale,
    left: 40 - (box.x + box.width / 2) * scale,
    top: 80 - (box.y + box.height) * scale,
  };
}
export function mountPortrait(img: HTMLImageElement, name: string) {
  const controller = new AbortController();
  let blobUrl: string | undefined,
    closed = false;
  img.classList.add("world-portrait");
  if (/^샘플모험가\d{2}$/.test(name)) {
    img.src = characterPortrait(name);
    img.style.cssText = "width:32px;height:40px;left:24px;top:40px;visibility:visible";
    return () => { controller.abort(); };
  }
  void (async () => {
    try {
      const response = await fetch(
        `/api/portrait/${encodeURIComponent(islandName(name))}`,
        { signal: controller.signal },
      );
      if (
        !response.ok ||
        !response.headers.get("content-type")?.startsWith("image/png")
      )
        throw Error("Unavailable");
      const values = response.headers
        .get("x-portrait-body")
        ?.split(",")
        .map(Number);
      const blob = await response.blob();
      if (closed) return;
      blobUrl = URL.createObjectURL(blob);
      img.src = blobUrl;
      await img.decode();
      if (closed) return;
      let body: BodyBox | null =
        values?.length === 4
          ? { x: values[0], y: values[1], width: values[2], height: values[3] }
          : null;
      if (!body) {
        // Same-origin relay permits a transparent-padding fallback if metadata is absent.
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const c = canvas.getContext("2d");
        if (c && canvas.width * canvas.height < 4_000_000) {
          c.drawImage(img, 0, 0);
          const data = c.getImageData(0, 0, canvas.width, canvas.height).data;
          let l = canvas.width,
            r = -1,
            t = canvas.height,
            b = -1;
          for (let y = 0; y < canvas.height; y++)
            for (let x = 0; x < canvas.width; x++)
              if (data[(y * canvas.width + x) * 4 + 3] > 40) {
                l = Math.min(l, x);
                r = Math.max(r, x);
                t = Math.min(t, y);
                b = Math.max(b, y);
              }
          if (r >= l)
            body = { x: l, y: t, width: r - l + 1, height: b - t + 1 };
        }
      }
      const layout = portraitLayout(img.naturalWidth, img.naturalHeight, body);
      for (const [k, v] of Object.entries(layout))
        img.style.setProperty(k, `${v}px`);
      img.dataset.normalized = body ? "body" : "fallback";
      img.dataset.bodyHeight = body
        ? String((body.height * layout.height) / img.naturalHeight)
        : "";
      img.style.visibility = "visible";
    } catch {
      if (!closed) {
        img.style.visibility = "visible";
        img.src = characterPortrait(name);
      }
    }
  })();
  return () => {
    closed = true;
    controller.abort();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
  };
}
