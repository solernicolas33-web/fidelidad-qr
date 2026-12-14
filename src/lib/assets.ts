export const STORE_BUCKET = "store-assets";

/** Solo se muestran imágenes del Storage propio, en la carpeta de ese local. */
export function isStoreAsset(url: string, businessId: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  return url.startsWith(`${base}/storage/v1/object/public/${STORE_BUCKET}/${businessId}/`);
}
