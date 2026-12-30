import type { PointerEvent } from 'react';

/**
 * Moves a card's hover spotlight with the pointer. The position is written as
 * CSS custom properties directly on the element so pointer movement never
 * triggers React re-renders.
 */
export function handleSpotlightMove(event: PointerEvent<HTMLElement>) {
  if (event.pointerType === 'touch') return;

  const card = event.currentTarget;
  const rect = card.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const x = ((event.clientX - rect.left) / rect.width) * 100;
  const y = ((event.clientY - rect.top) / rect.height) * 100;
  card.style.setProperty('--spot-x', `${x.toFixed(1)}%`);
  card.style.setProperty('--spot-y', `${y.toFixed(1)}%`);
}
