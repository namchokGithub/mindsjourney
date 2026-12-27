/** A PNG, because programs that open an SVG often cannot read WebP. */
export const LOGO_URL = `${import.meta.env.BASE_URL}images/mindsjourney-128x128.png`;

export async function loadLogo(): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = LOGO_URL;
  await image.decode();
  return image;
}
