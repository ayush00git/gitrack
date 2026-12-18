import Link from "next/link";

export function RepositoryBreadcrumb() {
  return (
    <p className="text-xs">
      <Link href="/repositories">Repositories</Link>
    </p>
  );
}
