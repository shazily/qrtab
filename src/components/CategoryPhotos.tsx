type CategoryPhotosProps = { name: string; urls?: string[] };

export function CategoryPhotos({ name, urls = [] }: CategoryPhotosProps) {
  if (!urls.length) return null;
  return (
    <div className="flex max-w-40 shrink-0 gap-2 overflow-x-auto" aria-label={`${name} photographs`}>
      {urls.map((url, index) => (
        <img key={url} src={url} alt={`${name} — restaurant photo ${index + 1}`} loading="lazy" className="size-24 shrink-0 rounded-md object-contain" />
      ))}
    </div>
  );
}