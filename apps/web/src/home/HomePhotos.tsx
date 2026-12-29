import { useEffect, useState } from "react";
import type { PhotosSnapshot } from "@home/shared";

export function HomePhotos({ photos, active }: { photos: PhotosSnapshot; active: boolean }) {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (!active || photos.items.length === 0) return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % photos.items.length), 8000);
    return () => window.clearInterval(timer);
  }, [active, photos.items.length]);
  const photo = photos.items[index];
  if (!photo) return <section className="card home-photos">Sin fotos</section>;
  return (
    <section className="card home-photos">
      <img src={`/api/photos/${photo.id}`} alt={photo.title} />
    </section>
  );
}
