import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center px-5 py-24 text-center">
      <p className="eyebrow">Not found</p>
      <h1 className="mt-3 font-display text-4xl text-forest-900">We couldn&apos;t find that page</h1>
      <p className="mt-3 text-stone-600">If you&apos;re looking for a booking, check the reference and try again.</p>
      <Link href="/" className="btn-primary mt-8">
        Back to Elara
      </Link>
    </div>
  );
}
