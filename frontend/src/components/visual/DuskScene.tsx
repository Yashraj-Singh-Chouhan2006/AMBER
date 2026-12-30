import type { CSSProperties } from 'react';

export type DuskSceneVariant = 'hero' | 'cta' | 'frame';

interface DuskSceneProps {
  variant?: DuskSceneVariant;
  className?: string;
}

const EMBERS: {
  x: string;
  y: string;
  size: string;
  delay: string;
  duration: string;
  drift: string;
}[] = [
  { x: '44%', y: '20%', size: '3px', delay: '-1.4s', duration: '11s', drift: '24px' },
  { x: '52%', y: '27%', size: '4px', delay: '-6.2s', duration: '13s', drift: '34px' },
  { x: '61%', y: '17%', size: '3px', delay: '-3.5s', duration: '10s', drift: '18px' },
  { x: '68%', y: '30%', size: '2px', delay: '-8.4s', duration: '14s', drift: '30px' },
  { x: '77%', y: '22%', size: '3px', delay: '-5.1s', duration: '12s', drift: '22px' },
  { x: '86%', y: '31%', size: '4px', delay: '-2.2s', duration: '15s', drift: '36px' },
  { x: '92%', y: '18%', size: '2px', delay: '-9.3s', duration: '11s', drift: '16px' },
  { x: '57%', y: '33%', size: '2px', delay: '-7.1s', duration: '13.5s', drift: '28px' },
  { x: '73%', y: '14%', size: '3px', delay: '-4.4s', duration: '12.5s', drift: '20px' },
  { x: '82%', y: '37%', size: '2px', delay: '-10.2s', duration: '16s', drift: '32px' },
];

const FAR_RIDGE =
  'M0 360 L86 322 L150 334 L228 278 L300 306 L366 292 L440 332 L524 270 L596 304 L654 300 L670 248 L724 238 L748 288 L832 262 L910 308 L1004 272 L1076 318 L1160 288 L1238 330 L1320 302 L1384 336 L1440 318 L1440 520 L0 520 Z';

const MID_RIDGE =
  'M0 400 L98 364 L176 382 L262 326 L338 358 L430 390 L520 338 L606 372 L694 320 L778 360 L866 330 L952 382 L1046 344 L1136 394 L1232 356 L1320 396 L1402 370 L1440 388 L1440 520 L0 520 Z';

const NEAR_RIDGE =
  'M0 444 L84 422 L160 436 L256 398 L346 430 L456 408 L556 446 L664 412 L772 440 L880 402 L970 438 L1058 416 L1104 376 L1136 394 L1168 362 L1208 444 L1298 422 L1382 446 L1440 430 L1440 520 L0 520 Z';

const FRONT_RIDGE =
  'M0 476 L128 462 L262 472 L398 456 L536 474 L684 462 L826 478 L978 462 L1118 474 L1262 462 L1372 472 L1440 466 L1440 520 L0 520 Z';

interface RidgeLayerProps {
  layer: 'far' | 'mid' | 'near' | 'front';
  path: string;
  fill: string;
}

function RidgeLayer({ layer, path, fill }: RidgeLayerProps) {
  return (
    <div className={`dusk-layer dusk-layer--ridge dusk-layer--ridge-${layer}`}>
      <div className={`dusk-enter--ridge dusk-enter--ridge-${layer}`}>
        <svg
          className="dusk-ridge"
          viewBox="0 0 1440 520"
          preserveAspectRatio="none"
          focusable="false"
        >
          <path d={path} fill={fill} />
        </svg>
      </div>
    </div>
  );
}

/**
 * Original CSS + SVG sunset illustration. Layers are driven by CSS custom
 * properties written by useHeroParallax on the hero section, while the rest of
 * the motion runs as compositor-only CSS keyframes.
 */
export function DuskScene({ variant = 'hero', className = '' }: DuskSceneProps) {
  return (
    <div className={`dusk-scene dusk-scene--${variant} ${className}`} aria-hidden="true">
      <div className="dusk-sky" />
      <div className="dusk-atmosphere dusk-atmosphere--one" />
      <div className="dusk-atmosphere dusk-atmosphere--two" />
      <div className="dusk-haze" />

      <div className="dusk-layer dusk-layer--sun-secondary">
        <div className="dusk-enter--sun dusk-enter--sun-secondary">
          <div className="dusk-sun dusk-sun--secondary" />
        </div>
      </div>

      <div className="dusk-layer dusk-layer--sun-primary">
        <div className="dusk-enter--sun dusk-enter--sun-primary">
          <div className="dusk-sun dusk-sun--primary" />
        </div>
      </div>

      <RidgeLayer layer="far" path={FAR_RIDGE} fill="#5C2A68" />
      <RidgeLayer layer="mid" path={MID_RIDGE} fill="#3C1C50" />
      <RidgeLayer layer="near" path={NEAR_RIDGE} fill="#251233" />
      <RidgeLayer layer="front" path={FRONT_RIDGE} fill="#160C20" />

      <div className="dusk-ember-field">
        {EMBERS.map((ember, index) => (
          <span
            key={index}
            className="dusk-ember"
            style={
              {
                '--ember-x': ember.x,
                '--ember-y': ember.y,
                '--ember-size': ember.size,
                '--ember-delay': ember.delay,
                '--ember-duration': ember.duration,
                '--ember-drift': ember.drift,
              } as CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
