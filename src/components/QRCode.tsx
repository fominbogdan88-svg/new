import { useMemo } from 'react';
import qrcode from 'qrcode-generator';

interface Props {
  text: string;
  size?: number;
}

export default function QRCode({ text, size = 220 }: Props) {
  const { path, count } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
      }
    }
    return { path: d, count: n };
  }, [text]);

  const quiet = 2;
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${count + quiet * 2} ${count + quiet * 2}`}
      className="rounded-xl bg-white p-1 shadow-xl"
      aria-label="QR-код для подключения команд"
    >
      <g transform={`translate(${quiet} ${quiet})`} fill="var(--surface)">
        <path d={path} />
      </g>
    </svg>
  );
}
