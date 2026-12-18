import React from 'react';

interface BrandLogoProps {
  alt?: string;
  className?: string;
  /** Gunakan versi teks terang secara paksa saat logo berada di atas background foto gelap. */
  forceDarkSurface?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  alt = 'Kasir Esefha',
  className = 'h-9 w-auto object-contain',
  forceDarkSurface = false,
}) => {
  if (forceDarkSurface) {
    return (
      <img
        src="/logo-kasir-esefha-dark.png"
        alt={alt}
        width={904}
        height={360}
        referrerPolicy="no-referrer"
        className={className}
      />
    );
  }

  return (
    <>
      <img
        src="/logo-kasir-esefha.png"
        alt={alt}
        width={904}
        height={360}
        referrerPolicy="no-referrer"
        className={`${className} dark:hidden`}
      />
      <img
        src="/logo-kasir-esefha-dark.png"
        alt={alt}
        width={904}
        height={360}
        referrerPolicy="no-referrer"
        className={`${className} hidden dark:block`}
      />
    </>
  );
};
