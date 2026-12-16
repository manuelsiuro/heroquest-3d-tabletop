export interface BannerState {
  text: string;
  tone: 'info' | 'danger' | 'victory';
  id: number;
}

export function Banner({ banner }: { banner: BannerState }) {
  const color = banner.tone === 'danger' ? '#ffb39a' : banner.tone === 'victory' ? '#bff2c4' : '#ffe2b0';
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[30%] z-30 flex justify-center px-4" role="status">
      <div
        key={banner.id}
        className="font-display max-w-3xl rounded-2xl bg-[linear-gradient(90deg,transparent,rgba(10,7,5,0.85)_20%,rgba(10,7,5,0.85)_80%,transparent)] px-16 py-4 text-center text-2xl sm:text-4xl"
        style={{ color, textShadow: '0 0 24px rgba(255,120,40,0.45), 0 2px 8px #000', animation: 'banner 1.4s ease both' }}
      >
        {banner.text}
      </div>
    </div>
  );
}
