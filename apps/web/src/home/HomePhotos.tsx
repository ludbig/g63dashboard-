import type { PhotosSnapshot } from "@home/shared";
import { usePreloadedSrc, useRandomRotation } from "./useRandomRotation";

export function HomePhotos({ photos, active }: { photos: PhotosSnapshot; active: boolean }) {
  const index = useRandomRotation(photos.items.length, active);
  const photo = photos.items[index];
  const src = usePreloadedSrc(photo ? `/api/photos/${photo.id}` : "");
  if (!photo) return <section className="card home-photos">Sin fotos</section>;
  return (
    <section className="card home-photos">
      <img src={src} alt={photo.title} />
    </section>
  );
}
