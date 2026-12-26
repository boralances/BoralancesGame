import { hashText } from '@/data/clientReviews';
import { radarPoint, radarPolygon } from '@/components/portfolio/radar';
import { SKILLS } from './portfolioStats';

export interface CertificateData {
  name: string;
  title: string;
  xp: number;
  contracts: number;
  quests: number;
  cpuLevels: number;
  /** null when the player has no recorded attempts. */
  accuracy: number | null;
  scores: number[];
  /** YYYY-MM-DD */
  issued: string;
}

export const CERTIFICATE_SIZE = { width: 2400, height: 1600 };

/** A checksum of the values printed on the certificate, so an edited copy no longer matches. */
export function certificateCode(data: CertificateData): string {
  const text = JSON.stringify([
    data.name, data.title, data.xp, data.contracts, data.quests, data.cpuLevels, data.accuracy, data.scores, data.issued,
  ]);
  return `KC-${hashText(text).toString(16).toUpperCase().padStart(8, '0')}`;
}

const escapeXml = (text: string) =>
  text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function certificateSvg(data: CertificateData): string {
  const { width, height } = CERTIFICATE_SIZE;
  const [cx, cy, radius] = [1760, 830, 270];
  const nameSize = Math.min(150, Math.floor(2150 / Math.max(8, [...data.name].length)));
  const stats: [string, string][] = [
    ['Total XP', data.xp.toLocaleString('en-US')],
    ['Contracts delivered', String(data.contracts)],
    ['3D quests cleared', String(data.quests)],
    ['CPU levels traced', String(data.cpuLevels)],
    ['Practice accuracy', data.accuracy === null ? 'No attempts yet' : `${data.accuracy}%`],
  ];
  const rings = [0.2, 0.4, 0.6, 0.8, 1]
    .map((f) => `<polygon points="${radarPolygon(SKILLS.map(() => radius * f), cx, cy)}" fill="none" stroke="#33506b" stroke-width="3"/>`)
    .join('');
  const axes = SKILLS.map((skill, i) => {
    const [x, y] = radarPoint(i, radius, cx, cy);
    const [lx, ly] = radarPoint(i, radius + 70, cx, cy);
    const anchor = Math.abs(lx - cx) < 20 ? 'middle' : lx > cx ? 'start' : 'end';
    const labelX = anchor === 'middle' ? lx : lx + (lx > cx ? -45 : 45);
    return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#33506b" stroke-width="3"/><text x="${labelX}" y="${ly + 14}" text-anchor="${anchor}" font-size="40" fill="#d5e3f2">${escapeXml(skill)} ${data.scores[i]}</text>`;
  }).join('');
  const shape = radarPolygon(data.scores.map((v) => (radius * Math.min(100, v)) / 100), cx, cy);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="'Segoe UI', Helvetica, Arial, sans-serif">
<rect width="${width}" height="${height}" fill="#0b1424"/>
<rect x="50" y="50" width="${width - 100}" height="${height - 100}" rx="36" fill="none" stroke="#5eead4" stroke-width="5"/>
<g transform="translate(160 150) scale(4.6)"><path d="M16 2 29 9v14l-13 7L3 23V9Z" fill="#0f766e"/><path d="M16 16 29 9v14l-13 7Z" fill="#134e4a"/><path d="M16 2 29 9l-13 7L3 9Z" fill="#5eead4"/><path d="M16 5 24 9l-8 4-8-4Z" fill="#ccfbf1"/></g>
<text x="340" y="245" font-size="58" font-weight="700" fill="#ffffff">KeyCraft Studio</text>
<text x="170" y="430" font-size="44" fill="#9fb3c8">This certificate records the studio work of</text>
<text x="165" y="${450 + nameSize}" font-size="${nameSize}" font-weight="700" fill="#ffffff">${escapeXml(data.name)}</text>
<text x="170" y="${540 + nameSize}" font-size="60" font-weight="600" fill="#fcd34d">${escapeXml(data.title)}</text>
${stats.map(([label, value], i) => `<text x="170" y="${890 + i * 86}" font-size="44" fill="#9fb3c8">${label}</text><text x="1130" y="${890 + i * 86}" text-anchor="end" font-size="48" font-weight="700" fill="#ffffff">${value}</text>`).join('')}
${rings}${axes}
<polygon points="${shape}" fill="#5eead4" fill-opacity=".35" stroke="#5eead4" stroke-width="6" stroke-linejoin="round"/>
<line x1="170" y1="1370" x2="2230" y2="1370" stroke="#33506b" stroke-width="3"/>
<text x="170" y="1450" font-size="42" fill="#d5e3f2">Issued ${data.issued}</text>
<text x="2230" y="1450" text-anchor="end" font-size="42" font-family="Consolas, Menlo, monospace" fill="#5eead4">${certificateCode(data)}</text>
</svg>`;
}

/** Draw the certificate on a 2400×1600 canvas and return it as a PNG. */
export async function certificatePng(data: CertificateData): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([certificateSvg(data)], { type: 'image/svg+xml' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = CERTIFICATE_SIZE.width;
    canvas.height = CERTIFICATE_SIZE.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas is not available');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG export failed'))), 'image/png')
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
