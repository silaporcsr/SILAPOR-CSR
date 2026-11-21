import React from 'react';

interface KaiLogoProps {
  customLogoDataUrl?: string;
  customLogos?: string[];
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  onDarkBg?: boolean;
}

/**
 * Precision vector SVG matching the official PT Kereta Api Indonesia (Persero) logo
 * uploaded by the user (viewBox 490x206):
 * - Bold italic geometric "K" (#241D60)
 * - Bold italic geometric "A" (#EB6824)
 * - Bold italic geometric "I" (#241D60)
 * - Dual white diagonal tracks flanking the orange railway swoosh curving upward from
 *   bottom-left of "A", bridging the gap to "I", and slicing cleanly to the right edge of "I".
 */
export const OFFICIAL_KAI_SVG_STRING = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 490 206" fill="none">
  <defs>
    <clipPath id="kai-ai-band">
      <path d="M164 206L255 20C263 5 275 0 293 0H354L394 206H332C324 206 320 200 318 192L314 172H248L226 206H164ZM275 126H314L308 62L275 126Z"/>
      <path d="M394 206L415 22C419 7 429 0 444 0H490L466 206H394Z"/>
    </clipPath>
    <clipPath id="kai-swoosh-clip">
      <path d="M164 206L255 20C263 5 275 0 293 0H354L394 206H332C324 206 320 200 318 192L314 172H248L226 206H164ZM275 126H314L308 62L275 126Z"/>
      <rect x="290" y="0" width="200" height="206"/>
    </clipPath>
  </defs>

  <!-- Letter K (#241D60) -->
  <path d="M29 0H93L76 81L152 10C161 2 171 0 184 0H242L127 97L158 206H132C123 206 116 201 111 193L74 140L60 206H0L29 0Z" fill="#241D60"/>

  <!-- Letter A (#EB6824) -->
  <path d="M164 206L255 20C263 5 275 0 293 0H354L394 206H332C324 206 320 200 318 192L314 172H248L226 206H164ZM275 126H314L308 62L275 126Z" fill="#EB6824"/>

  <!-- Letter I (#241D60) -->
  <path d="M394 206L415 22C419 7 429 0 444 0H490L466 206H394Z" fill="#241D60"/>

  <!-- White diagonal rail cut across A and I -->
  <path d="M170 206C236 142 332 82 484 42L481 65C335 103 244 156 188 206Z" fill="#FFFFFF"/>

  <!-- Sweeping orange railway ribbon bridging across A-I gap and slicing I -->
  <path d="M178 206C245 144 340 87 483 48L482 57C342 96 248 150 185 206Z" fill="#EB6824"/>
</svg>`;

export const KaiLogo: React.FC<KaiLogoProps> = ({
  customLogoDataUrl,
  customLogos,
  size = 'md',
  className = '',
  onDarkBg = false,
}) => {
  const heightClass = size === 'sm' ? 'h-7' : size === 'lg' ? 'h-11' : 'h-8 sm:h-9';
  const activeLogos =
    customLogos && customLogos.length > 0
      ? customLogos.filter(Boolean)
      : customLogoDataUrl
        ? [customLogoDataUrl]
        : [];

  const logoElement =
    activeLogos.length > 0 ? (
      <div className={`inline-flex items-center gap-2 shrink-0 ${className}`}>
        {activeLogos.map((logoSrc, index) => (
          <img
            key={`${index}-${logoSrc.slice(0, 32)}`}
            src={logoSrc}
            alt={`Logo Instansi ${index + 1}`}
            referrerPolicy="no-referrer"
            className={`${heightClass} w-auto max-w-[140px] object-contain shrink-0`}
          />
        ))}
      </div>
    ) : (
      <svg
        viewBox="0 0 490 206"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-label="Logo Resmi PT KAI"
        className={`${heightClass} w-auto shrink-0 ${className}`}
      >
        {/* Letter K (#241D60) */}
        <path
          d="M29 0H93L76 81L152 10C161 2 171 0 184 0H242L127 97L158 206H132C123 206 116 201 111 193L74 140L60 206H0L29 0Z"
          fill="#241D60"
        />
        {/* Letter A (#EB6824) */}
        <path
          d="M164 206L255 20C263 5 275 0 293 0H354L394 206H332C324 206 320 200 318 192L314 172H248L226 206H164ZM275 126H314L308 62L275 126Z"
          fill="#EB6824"
        />
        {/* Letter I (#241D60) */}
        <path
          d="M394 206L415 22C419 7 429 0 444 0H490L466 206H394Z"
          fill="#241D60"
        />
        {/* White curved cut slicing A and bridging into upper-middle I */}
        <path
          d="M170 206C236 142 332 82 484 42L481 65C335 103 244 156 188 206Z"
          fill="#FFFFFF"
        />
        {/* Sweeping orange railway swoosh inside white cut, extending flush to right edge of I */}
        <path
          d="M178 206C245 144 340 87 483 48L482 57C342 96 248 150 185 206Z"
          fill="#EB6824"
        />
      </svg>
    );

  if (onDarkBg) {
    return (
      <div className="bg-white rounded-md px-2.5 py-1 inline-flex items-center justify-center shrink-0">
        {logoElement}
      </div>
    );
  }

  return logoElement;
};

/**
 * Vector emblem faithfully reproducing the "CSR KAI — Memberi Dengan Hati" logo uploaded by the user.
 */
export const KaiCsrLogo: React.FC<{ size?: 'sm' | 'md'; className?: string }> = ({
  size = 'md',
  className = '',
}) => {
  const heightClass = size === 'sm' ? 'h-14' : 'h-20';
  const ribbonPathId = React.useId();

  return (
    <svg
      viewBox="0 0 188 216"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Logo CSR KAI Memberi Dengan Hati"
      className={`${heightClass} w-auto shrink-0 ${className}`}
    >
      <defs>
        <path id={ribbonPathId} d="M24 166C66 181 124 181 164 166" />
      </defs>

      {/* Left figure head (Orange #EB6824) with dual white diagonal speed lines */}
      <circle cx="44" cy="20" r="14.5" fill="#EB6824" />
      <path d="M26 26L61 11" stroke="#FFFFFF" strokeWidth="2.4" />
      <path d="M28 31L62 17" stroke="#FFFFFF" strokeWidth="1.9" />

      {/* Right figure head (Navy #241D60) */}
      <circle cx="152" cy="56" r="10.5" fill="#241D60" />

      {/* Left orange curved heart-arrow arm */}
      <path
        d="M42 156C14 134 3 88 15 53C22 33 41 30 61 45C78 58 94 81 103 97L110 91L113 116L89 107L95 102C83 84 68 67 52 57C39 49 30 56 28 72C25 97 38 128 65 149L42 156Z"
        fill="#EB6824"
      />
      <path
        d="M55 55C72 67 87 84 98 101"
        stroke="#F6A267"
        strokeWidth="4.5"
        strokeLinecap="round"
        opacity="0.72"
      />

      {/* Right navy & cyan heart figure sweeping down to leaf stem */}
      <path
        d="M113 115C121 94 135 69 154 69C173 69 182 86 177 110C171 142 148 176 121 196C138 174 153 144 156 115C158 97 150 87 138 89C128 91 120 105 113 115Z"
        fill="#241D60"
      />
      <path
        d="M121 196C139 172 153 142 156 113C157 100 153 91 146 88C156 87 164 98 161 117C157 145 142 175 121 196Z"
        fill="#009EE2"
      />

      {/* Center CSR text (Green #4DB848) */}
      <text
        x="67"
        y="130"
        fill="#4DB848"
        fontFamily="Plus Jakarta Sans, Arial, sans-serif"
        fontWeight="900"
        fontSize="24"
        letterSpacing="-0.5"
      >
        CSR
      </text>

      {/* Center mini KAI logo */}
      <g transform="translate(83, 134) scale(0.118)">
        <path
          d="M29 0H93L76 81L152 10C161 2 171 0 184 0H242L127 97L158 206H132C123 206 116 201 111 193L74 140L60 206H0L29 0Z"
          fill="#241D60"
        />
        <path
          d="M164 206L255 20C263 5 275 0 293 0H354L394 206H332C324 206 320 200 318 192L314 172H248L226 206H164ZM275 126H314L308 62L275 126Z"
          fill="#EB6824"
        />
        <path d="M394 206L415 22C419 7 429 0 444 0H490L466 206H394Z" fill="#241D60" />
        <path d="M170 206C236 142 332 82 487 42L484 65C335 103 244 156 188 206Z" fill="#FFFFFF" />
        <path d="M178 206C245 144 340 87 486 48L485 57C342 96 248 150 185 206Z" fill="#EB6824" />
      </g>

      {/* Dark gray ribbon back-folds */}
      <path d="M21 151L37 146L37 161Z" fill="#6D6E71" />
      <path d="M169 152L153 147L153 162Z" fill="#6D6E71" />

      {/* Green curved ribbon banner */}
      <path
        d="M18 151C58 168 132 169 170 152L165 174C127 190 59 189 23 172Z"
        fill="#4DB848"
      />
      <text
        fill="#FFFFFF"
        fontFamily="Plus Jakarta Sans, Arial, sans-serif"
        fontWeight="700"
        fontSize="12"
      >
        <textPath href={`#${ribbonPathId}`} startOffset="50%" textAnchor="middle">
          Memberi Dengan Hati
        </textPath>
      </text>

      {/* Three green leaves at bottom tip */}
      <path d="M121 196C112 199 106 206 102 214C111 213 119 206 121 196Z" fill="#4DB848" />
      <path d="M121 196C121 204 123 210 126 216C131 209 128 202 121 196Z" fill="#72BF44" />
      <path d="M122 196C130 196 138 201 142 208C134 209 126 204 122 196Z" fill="#4DB848" />
    </svg>
  );
};

export interface PdfLogoRenderItem {
  dataUrl: string;
  widthMm: number;
  heightMm: number;
}

async function rasterizeLogoForPdf(sourceUrl: string): Promise<PdfLogoRenderItem | null> {
  if (typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const targetHeight = 96;
        const ratio = img.width > 0 && img.height > 0 ? img.width / img.height : 490 / 206;
        canvas.width = Math.max(24, Math.round(targetHeight * ratio));
        canvas.height = targetHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const heightMm = 11.3;
        const widthMm = Math.min(34, Math.max(8, Number((heightMm * ratio).toFixed(2))));
        resolve({ dataUrl: canvas.toDataURL('image/png'), widthMm, heightMm });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = sourceUrl;
  });
}

/**
 * Generates crisp PNG data URLs for all configured logos (or the default PT KAI SVG)
 * for embedding into jsPDF letterheads.
 */
export async function getKaiLogosPngForPdf(
  customLogos?: string[],
  customLogoDataUrl?: string,
): Promise<PdfLogoRenderItem[]> {
  const sources =
    customLogos && customLogos.length > 0
      ? customLogos.filter(Boolean)
      : customLogoDataUrl
        ? [customLogoDataUrl]
        : [`data:image/svg+xml;utf8,${encodeURIComponent(OFFICIAL_KAI_SVG_STRING)}`];

  const items = await Promise.all(sources.map((src) => rasterizeLogoForPdf(src)));
  return items.filter((item): item is PdfLogoRenderItem => item !== null);
}

export async function getKaiLogoPngForPdf(customLogoDataUrl?: string): Promise<string | null> {
  const items = await getKaiLogosPngForPdf(undefined, customLogoDataUrl);
  return items[0]?.dataUrl || null;
}
