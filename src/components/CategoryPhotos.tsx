type CategoryPhotosProps = { name: string; urls?: string[] };

export function CategoryPhotos({ name, urls = [] }: CategoryPhotosProps) {
  if (!urls.length) return null;
  return (
    <div className="my-3 flex gap-3 overflow-x-auto pb-2" aria-label={`${name} photographs`}>
      {urls.map((url, index) => (
        <img key={url} src={url} alt={`${name} — restaurant photo ${index + 1}`} loading="lazy" className="h-32 w-44 shrink-0 rounded-md object-cover sm:h-40 sm:w-56" />
      ))}
    </div>
  );
}