import Link from "next/link";

export function SectionHeader({
  title,
  href,
  linkLabel = "Show all",
}: {
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="section-header">
      <h2 className="section-title">{title}</h2>
      {href ? (
        <Link href={href} className="section-link">
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}
