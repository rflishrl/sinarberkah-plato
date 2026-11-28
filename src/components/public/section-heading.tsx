export function SectionHeading({
  eyebrow,
  title,
}: {
  eyebrow: string;
  title: string;
}) {
  return (
    <div className="mx-auto max-w-2xl text-center">
      <p className="text-sm font-bold tracking-wider text-brand uppercase">{eyebrow}</p>
      <h2 className="mt-2 font-heading text-2xl leading-tight font-bold text-ink sm:text-3xl">
        {title}
      </h2>
    </div>
  );
}
