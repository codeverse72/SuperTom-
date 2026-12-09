import React from 'react';
import { CrateThemeVariantDto } from '../services/types';

interface CrateChestArtProps {
  variant: CrateThemeVariantDto;
  isOpen?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const THEME_PALETTES: Record<
  CrateThemeVariantDto,
  {
    bodyTop: string;
    bodyBottom: string;
    lidTop: string;
    lidBottom: string;
    trim: string;
    trimHighlight: string;
    glow: string;
    gem: string;
    gemGlow: string;
  }
> = {
  wooden: {
    bodyTop: '#78350F',
    bodyBottom: '#451A03',
    lidTop: '#92400E',
    lidBottom: '#78350F',
    trim: '#D97706',
    trimHighlight: '#FDE68A',
    glow: 'rgba(245, 158, 11, 0.28)',
    gem: '#10B981',
    gemGlow: '#6EE7B7',
  },
  silver_blue: {
    bodyTop: '#1E3A8A',
    bodyBottom: '#0F172A',
    lidTop: '#2563EB',
    lidBottom: '#1E40AF',
    trim: '#94A3B8',
    trimHighlight: '#E2E8F0',
    glow: 'rgba(56, 189, 248, 0.35)',
    gem: '#38BDF8',
    gemGlow: '#BAE6FD',
  },
  royal_purple: {
    bodyTop: '#581C87',
    bodyBottom: '#2E1065',
    lidTop: '#7E22CE',
    lidBottom: '#581C87',
    trim: '#F59E0B',
    trimHighlight: '#FEF08A',
    glow: 'rgba(168, 85, 247, 0.42)',
    gem: '#E879F9',
    gemGlow: '#F5D0FE',
  },
  titan_gold: {
    bodyTop: '#B45309',
    bodyBottom: '#78350F',
    lidTop: '#F59E0B',
    lidBottom: '#D97706',
    trim: '#FDE047',
    trimHighlight: '#FEF9C3',
    glow: 'rgba(251, 191, 36, 0.48)',
    gem: '#F97316',
    gemGlow: '#FED7AA',
  },
  diamond_royal: {
    bodyTop: '#312E81',
    bodyBottom: '#1E1B4B',
    lidTop: '#4338CA',
    lidBottom: '#312E81',
    trim: '#67E8F9',
    trimHighlight: '#ECFEFF',
    glow: 'rgba(103, 232, 249, 0.52)',
    gem: '#22D3EE',
    gemGlow: '#CFFAFE',
  },
  legendary_obsidian: {
    bodyTop: '#18181B',
    bodyBottom: '#09090B',
    lidTop: '#27272A',
    lidBottom: '#09090B',
    trim: '#F5B014',
    trimHighlight: '#FEF08A',
    glow: 'rgba(245, 176, 20, 0.72)',
    gem: '#FACC15',
    gemGlow: '#FFFFFF',
  },
};

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'w-10 h-10',
  sm: 'w-14 h-14',
  md: 'w-20 h-20',
  lg: 'w-28 h-28',
};

export const CrateChestArt: React.FC<CrateChestArtProps> = ({
  variant,
  isOpen = false,
  size = 'md',
  className = '',
}) => {
  const palette = THEME_PALETTES[variant] || THEME_PALETTES.wooden;
  const uid = React.useId().replace(/:/g, '');
  const isLegendary = variant === 'legendary_obsidian';
  const isDiamond = variant === 'diamond_royal';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${SIZE_CLASSES[size]} ${className}`}
      style={{
        filter: `drop-shadow(0 6px 14px ${palette.glow})`,
      }}
    >
      <svg viewBox="0 0 120 110" className="w-full h-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={`body-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.bodyTop} />
            <stop offset="100%" stopColor={palette.bodyBottom} />
          </linearGradient>
          <linearGradient id={`lid-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.lidTop} />
            <stop offset="100%" stopColor={palette.lidBottom} />
          </linearGradient>
          <linearGradient id={`trim-${uid}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={palette.trimHighlight} />
            <stop offset="50%" stopColor={palette.trim} />
            <stop offset="100%" stopColor="#92400E" />
          </linearGradient>
          <radialGradient id={`beam-${uid}`} cx="50%" cy="60%" r="60%">
            <stop offset="0%" stopColor="#FEF08A" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#F59E0B" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Ground Shadow & Prestige Aura */}
        <ellipse cx="60" cy="96" rx="46" ry="9" fill="#000000" opacity="0.55" />
        {(isLegendary || isDiamond) && (
          <ellipse cx="60" cy="60" rx="52" ry="42" fill={`url(#beam-${uid})`} opacity={isLegendary ? '0.45' : '0.28'} />
        )}

        {/* Inner golden light beam when open */}
        {isOpen && (
          <polygon points="22,48 98,48 112,4 8,4" fill={`url(#beam-${uid})`} />
        )}

        {/* Chest Base */}
        <path
          d="M16 52 L104 52 L100 90 C99.5 93 97 95 93 95 L27 95 C23 95 20.5 93 20 90 Z"
          fill={`url(#body-${uid})`}
          stroke={`url(#trim-${uid})`}
          strokeWidth="3.5"
        />

        {/* Vertical reinforcement straps */}
        <rect x="27" y="53" width="8" height="41" rx="2" fill={`url(#trim-${uid})`} opacity="0.9" />
        <rect x="85" y="53" width="8" height="41" rx="2" fill={`url(#trim-${uid})`} opacity="0.9" />

        {/* Gold coins peeking when open */}
        {isOpen && (
          <g>
            <circle cx="42" cy="49" r="7" fill="#FACC15" stroke="#B45309" strokeWidth="1.5" />
            <circle cx="58" cy="46" r="8" fill="#FDE047" stroke="#B45309" strokeWidth="1.5" />
            <circle cx="74" cy="49" r="7" fill="#F59E0B" stroke="#92400E" strokeWidth="1.5" />
          </g>
        )}

        {/* Chest Lid (shifts upward & tilts slightly when opened) */}
        <g transform={isOpen ? 'translate(0, -18) rotate(-8 20 48)' : ''}>
          <path
            d="M14 52 C14 27 28 18 60 18 C92 18 106 27 106 52 Z"
            fill={`url(#lid-${uid})`}
            stroke={`url(#trim-${uid})`}
            strokeWidth="3.5"
          />
          <path
            d="M27 24 L35 21 L35 51 L27 51 Z"
            fill={`url(#trim-${uid})`}
            opacity="0.92"
          />
          <path
            d="M85 21 L93 24 L93 51 L85 51 Z"
            fill={`url(#trim-${uid})`}
            opacity="0.92"
          />
          {/* Legendary Crown Crest */}
          {isLegendary && (
            <path
              d="M46 18 L51 7 L60 14 L69 7 L74 18 Z"
              fill="#FDE047"
              stroke="#B45309"
              strokeWidth="1.8"
            />
          )}
          {/* Diamond Facets for Elite */}
          {isDiamond && (
            <g>
              <polygon points="60,21 67,30 60,39 53,30" fill="#67E8F9" stroke="#FFFFFF" strokeWidth="1.2" />
              <polygon points="41,28 45,34 41,40 37,34" fill="#A5F3FC" />
              <polygon points="79,28 83,34 79,40 75,34" fill="#A5F3FC" />
            </g>
          )}
          {/* Center Top Gem Medallion */}
          {!isDiamond && (
            <circle cx="60" cy="34" r="5.5" fill={palette.gem} stroke={palette.gemGlow} strokeWidth="1.5" />
          )}
        </g>

        {/* Center Lock Plate */}
        <rect
          x="49"
          y="45"
          width="22"
          height="22"
          rx="5"
          fill={`url(#trim-${uid})`}
          stroke="#451A03"
          strokeWidth="1.5"
        />
        <circle cx="60" cy="54" r="4.2" fill={palette.gem} stroke={palette.gemGlow} strokeWidth="1.2" />
        <path d="M58.5 57 L61.5 57 L62.2 63 L57.8 63 Z" fill="#1F2937" />
      </svg>
    </div>
  );
};

export const MuskCoinEmblem: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const dim = size === 'sm' ? 'w-7 h-7 text-xs' : size === 'lg' ? 'w-20 h-20 text-3xl' : 'w-11 h-11 text-base';
  return (
    <div
      className={`${dim} rounded-full bg-gradient-to-br from-[#FEF08A] via-[#F5B014] to-[#B45309] p-[2px] shadow-[0_0_20px_rgba(245,176,20,0.6)] inline-flex items-center justify-center shrink-0 select-none`}
    >
      <div className="w-full h-full rounded-full bg-gradient-to-b from-[#F59E0B] via-[#D97706] to-[#78350F] border border-[#FEF08A]/70 flex items-center justify-center font-black text-[#FFFBEB] tracking-tighter shadow-inner">
        M
      </div>
    </div>
  );
};
