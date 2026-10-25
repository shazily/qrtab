type CategoryPhotosProps = { name: string; urls?: string[] };

export function CategoryPhotos({ name, urls = [] }: CategoryPhotosProps) {
  if (!urls.length) return null;
  return (
    <div className="my-2 flex gap-2 overflow-x-auto pb-1" aria-label={`${name} photographs`}>
      {urls.map((url, index) => (
        <img key={url} src={url} alt={`${name} — restaurant photo ${index + 1}`} loading="lazy" className="h-20 w-28 shrink-0 rounded-md object-contain sm:h-24 sm:w-32" />
      ))}
    </div>
  );
}