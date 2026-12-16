import { brand } from '@dopotluck/shared';
import Image from 'next/image';

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-24 text-center">
      <Image src="/icon.png" alt="" width={112} height={112} className="rounded-3xl" priority />
      <h1 className="text-4xl font-bold text-brand">{brand.name}</h1>
      <p className="text-lg text-ink-muted">{brand.tagline}</p>
      <p className="max-w-md text-ink">
        Plan potlucks and parties, invite friends and see who&rsquo;s bringing what.
      </p>
    </main>
  );
}
