import React, {useId} from 'react';
import {
  ESEFHA_ICON_REGISTRY,
  type EsefhaIconName,
  type EsefhaIconVariant,
  type EsefhaSvgLayer,
} from './EsefhaIconRegistry';

import {
  ESEFHA_ICON_ROLE_MAP,
  ICON_TONE_CSS_VARS,
} from '../../utils/iconColors';

export interface EsefhaIconProps {
  name: EsefhaIconName;
  variant?: EsefhaIconVariant;
  size?: number | string;
  color?: string;
  secondaryColor?: string;
  colorMode?: 'semantic' | 'inherit';
  strokeWidth?: number;
  className?: string;
  'aria-hidden'?: boolean | 'true' | 'false';
  'aria-label'?: string;
  title?: string;
}

export const EsefhaIcon: React.FC<EsefhaIconProps> = ({
  name,
  variant = 'inactive',
  size = 20,
  color,
  secondaryColor,
  colorMode = 'semantic',
  strokeWidth,
  className = '',
  'aria-hidden': ariaHidden,
  'aria-label': ariaLabel,
  title,
}) => {
  const uid = useId();
  const safeIdPrefix = uid.replace(/:/g, '');
  const definition = ESEFHA_ICON_REGISTRY[name];
  const layers = definition.variants[variant];

  const isExplicitlyLabeled =
    Boolean(ariaLabel) && ariaHidden !== true && ariaHidden !== 'true';

  const useSemantic = colorMode === 'semantic' && color === undefined;
  const semanticRole = ESEFHA_ICON_ROLE_MAP[name];
  const semanticVars = ICON_TONE_CSS_VARS[semanticRole];

  const resolveLayerPaint = (layer: EsefhaSvgLayer) => {
    const isSecondary = layer.role === 'secondary';
    const primaryTone = useSemantic ? semanticVars.fg : (color ?? 'currentColor');
    const resolvedSecondary = useSemantic
      ? (secondaryColor ?? semanticVars.sec)
      : secondaryColor;
    const hasExplicitSecondary = Boolean(resolvedSecondary);
    const resolvedTone =
      isSecondary && hasExplicitSecondary ? resolvedSecondary! : primaryTone;
    const opacity =
      isSecondary && !hasExplicitSecondary ? layer.fallbackOpacity : undefined;

    if (layer.paint === 'fill') {
      return {
        fill: resolvedTone,
        fillOpacity: opacity,
        stroke: 'none',
      };
    }

    return {
      fill: 'none',
      stroke: resolvedTone,
      strokeOpacity: opacity,
      strokeWidth: strokeWidth ?? layer.strokeWidth ?? 1.85,
      strokeLinecap: layer.strokeLinecap ?? 'round',
      strokeLinejoin: layer.strokeLinejoin ?? 'round',
    };
  };

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={definition.viewBox}
      width={size}
      height={size}
      fill="none"
      className={`inline-block shrink-0 select-none ${className}`.trim()}
      role={isExplicitlyLabeled ? 'img' : undefined}
      aria-label={isExplicitlyLabeled ? ariaLabel : undefined}
      aria-hidden={isExplicitlyLabeled ? undefined : (ariaHidden ?? true)}
      focusable="false"
    >
      {title && <title>{title}</title>}

      <defs>
        {layers.map((layer, index) => {
          if (!layer.cutoutStrokes || layer.cutoutStrokes.length === 0) {
            return null;
          }
          const maskId = `esefha-mask-${safeIdPrefix}-${index}`;
          return (
            <mask key={maskId} id={maskId}>
              <rect x="0" y="0" width="24" height="24" fill="#ffffff" />
              {layer.cutoutStrokes.map((cut, cutIdx) => (
                <path
                  key={cutIdx}
                  d={cut.d}
                  fill="none"
                  stroke="#000000"
                  strokeWidth={cut.strokeWidth}
                  strokeLinecap={cut.strokeLinecap ?? 'round'}
                  strokeLinejoin={cut.strokeLinejoin ?? 'round'}
                />
              ))}
            </mask>
          );
        })}
      </defs>

      {layers.map((layer, index) => {
        const paintProps = resolveLayerPaint(layer);
        const maskAttr =
          layer.cutoutStrokes && layer.cutoutStrokes.length > 0
            ? `url(#esefha-mask-${safeIdPrefix}-${index})`
            : undefined;

        if (layer.tag === 'path') {
          return (
            <path
              key={index}
              d={layer.d}
              fillRule={layer.fillRule}
              clipRule={layer.clipRule}
              mask={maskAttr}
              {...paintProps}
            />
          );
        }

        if (layer.tag === 'rect') {
          return (
            <rect
              key={index}
              x={layer.x}
              y={layer.y}
              width={layer.width}
              height={layer.height}
              rx={layer.rx}
              mask={maskAttr}
              {...paintProps}
            />
          );
        }

        if (layer.tag === 'circle') {
          return (
            <circle
              key={index}
              cx={layer.cx}
              cy={layer.cy}
              r={layer.r}
              mask={maskAttr}
              {...paintProps}
            />
          );
        }

        return (
          <line
            key={index}
            x1={layer.x1}
            y1={layer.y1}
            x2={layer.x2}
            y2={layer.y2}
            mask={maskAttr}
            {...paintProps}
          />
        );
      })}
    </svg>
  );
};
