export interface BannerState {
  text: string;
  /** Who the words are about, over them. */
  title?: string;
  tone: 'info' | 'danger' | 'victory' | 'wonder';
  id: number;
  /** How long it shows, in ms: its animation fills the whole time. */
  ms: number;
}

const GRADIENT: Record<BannerState['tone'], string> = {
  info: 'linear-gradient(180deg, #fff4d8 0%, #ffd38a 35%, #d9792c 70%, #7a2c0c 100%)',
  danger: 'linear-gradient(180deg, #ffe0d4 0%, #ff8a6a 35%, #c42a12 70%, #5a0c04 100%)',
  wonder: 'linear-gradient(180deg, #fffbe6 0%, #ffe9a8 35%, #f0b43c 70%, #8a5310 100%)',
  victory: 'linear-gradient(180deg, #f4ffe8 0%, #cdf2a4 35%, #7fb24a 70%, #2e4a12 100%)',
};

export function Banner({ banner }: { banner: BannerState }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[28%] z-30 flex justify-center px-4" role="status">
      <div
        key={banner.id}
        className="f-banner-anim flex flex-col items-center gap-2 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.78)_0%,rgba(0,0,0,0.5)_45%,transparent_72%)] px-8 py-6 sm:px-20"
        style={{ animation: `f-banner ${banner.ms}ms ease both` }}
      >
        <div className="f-rule w-[min(28.75rem,70vw)]" aria-hidden="true" />
        <div
          className="f-logo max-w-3xl text-center text-[2rem] sm:text-[3.2rem]"
          style={{ backgroundImage: GRADIENT[banner.tone] }}
        >
          {banner.title ?? banner.text}
        </div>
        {banner.title && <p className="max-w-xl text-center font-display text-[1.02rem] leading-snug text-[#ffe9d2] [text-shadow:0_1px_4px_#000] sm:text-[1.3rem]">{banner.text}</p>}
        <div className="f-rule w-[min(28.75rem,70vw)]" aria-hidden="true" />
      </div>
    </div>
  );
}
