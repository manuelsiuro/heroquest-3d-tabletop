// An address as a picture that a phone's camera reads.
import { useEffect, useState } from 'react';

export function Qr({ url, className }: { url: string; className: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let on = true;
    void import('qrcode-generator').then(({ default: qrcode }) => {
      const qr = qrcode(0, 'M');
      qr.addData(url);
      qr.make();
      if (on) setSvg(`data:image/svg+xml,${encodeURIComponent(qr.createSvgTag({ cellSize: 8, margin: 24 }))}`);
    });
    return () => {
      on = false;
    };
  }, [url]);
  return svg ? <img src={svg} alt={url} className={`aspect-square rounded-sm bg-white ${className}`} /> : <span className={`block aspect-square ${className}`} />;
}
