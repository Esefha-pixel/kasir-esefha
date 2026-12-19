import React from 'react';

interface BrandLogoProps {
  alt?: string;
  className?: string;
  /** Gunakan versi teks terang secara paksa saat logo berada di atas background foto gelap. */
  forceDarkSurface?: boolean;
  /** Gunakan versi teks gelap secara paksa saat logo berada di atas background terang (mis. landing page). */
  forceLightSurface?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  alt = 'MejaNota',
  className = 'h-9 w-auto object-contain',
  forceDarkSurface = false,
  forceLightSurface = false,
}) => {
  if (forceDarkSurface) {
    return (
      <img
        src="/logo-mejanota-dark.png"
        alt={alt}
        width={1200}
        height={343}
        referrerPolicy="no-referrer"
        className={className}
      />
    );
  }

  if (forceLightSurface) {
    return (
      <img
        src="/logo-mejanota.png"
        alt={alt}
        width={1200}
        height={343}
        referrerPolicy="no-referrer"
        className={className}
      />
    );
  }

  return (
    <>
      <img
        src="/logo-mejanota.png"
        alt={alt}
        width={1200}
        height={343}
        referrerPolicy="no-referrer"
        className={`${className} dark:hidden`}
      />
      <img
        src="/logo-mejanota-dark.png"
        alt={alt}
        width={1200}
        height={343}
        referrerPolicy="no-referrer"
        className={`${className} hidden dark:block`}
      />
    </>
  );
};
