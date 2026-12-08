import { useState } from "react";
import { ChevronLeft, ChevronRight, ImageOff } from "lucide-react";
import type { AuctionImage } from "../../types/api";

interface ImageGalleryProps {
  images: AuctionImage[];
  title: string;
}

const ImageGallery = ({ images, title }: ImageGalleryProps) => {
  const [current, setCurrent] = useState(0);

  if (!images.length) {
    return (
      <div className="flex aspect-video items-center justify-center rounded-2xl bg-surface-2 text-muted">
        <ImageOff className="size-10" />
      </div>
    );
  }

  const prev = () => setCurrent((i) => (i - 1 + images.length) % images.length);
  const next = () => setCurrent((i) => (i + 1) % images.length);

  return (
    <div className="flex flex-col gap-3">
      {/* main image */}
      <div className="relative overflow-hidden rounded-2xl bg-surface-2 aspect-video">
        <img
          src={images[current].url}
          alt={`${title} — image ${current + 1}`}
          className="size-full object-cover"
        />
        {images.length > 1 && (
          <>
            <button
              onClick={prev}
              aria-label="Previous image"
              className="absolute left-3 top-1/2 -translate-y-1/2 flex size-9 items-center justify-center rounded-full bg-bg/80 text-ink backdrop-blur-sm hover:bg-bg transition-colors"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              onClick={next}
              aria-label="Next image"
              className="absolute right-3 top-1/2 -translate-y-1/2 flex size-9 items-center justify-center rounded-full bg-bg/80 text-ink backdrop-blur-sm hover:bg-bg transition-colors"
            >
              <ChevronRight className="size-5" />
            </button>
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex gap-1.5">
              {images.map((_, i) => (
                <button
                  key={i}
                  onClick={() => setCurrent(i)}
                  aria-label={`Image ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${
                    i === current ? "w-5 bg-accent" : "w-1.5 bg-bg/60"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* thumbnails */}
      {images.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {images.map((img, i) => (
            <button
              key={img.publicId}
              onClick={() => setCurrent(i)}
              className={`flex-none size-16 overflow-hidden rounded-lg border-2 transition-all ${
                i === current ? "border-accent" : "border-line hover:border-muted"
              }`}
            >
              <img
                src={img.url}
                alt={`Thumbnail ${i + 1}`}
                className="size-full object-cover"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default ImageGallery;
