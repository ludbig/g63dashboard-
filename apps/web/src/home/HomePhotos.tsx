import type { PhotosSnapshot } from "@home/shared";
import { useRandomRotation } from "./useRandomRotation";

export function HomePhotos({ photos, active }: { photos: PhotosSnapshot; active: boolean }) {
  const index = useRandomRotation(photos.items.length, active);
  const photo = photos.items[index];
  if (!photo) return <section className="card home-photos">Sin fotos</section>;
  return (
    <section className="card home-photos">
      <img key={photo.id} src={`/api/photos/${photo.id}`} alt={photo.title} />
    </section>
  );
}
