export function PageHeader({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <section className="border-b border-line bg-surface py-12 lg:py-16">
      <div className="container-page">
        <h1 className="font-heading text-3xl font-extrabold text-ink sm:text-4xl">
          {title}
        </h1>
        {description ? (
          <p className="mt-3 max-w-2xl text-base text-ink-muted">{description}</p>
        ) : null}
      </div>
    </section>
  );
}
