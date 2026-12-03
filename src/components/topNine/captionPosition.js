import collageLayout from './collageLayout.js';
import {normalizeCaptionPosition} from './core';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function captionPlacement(index, savedPosition, captionHalfHeight = 9) {
  const position = normalizeCaptionPosition(savedPosition);
  const tile = collageLayout.layouts[index];
  const halfHeight = clamp(captionHalfHeight, 1, 30);
  const insetY = Math.max(12, halfHeight + 4);
  const y = clamp(position?.y ?? (tile.caption[1] - tile.y) / tile.height * 100, insetY, 100 - insetY);

  // On a convex tile, the narrower edges at the top and bottom bound the whole label.
  const edgesAtHeight = height => {
    const row = tile.y + height / 100 * tile.height;
    return tile.points.flatMap(([x1, y1], i) => {
      const [x2, y2] = tile.points[(i + 1) % tile.points.length];
      if (row < Math.min(y1, y2) || row > Math.max(y1, y2) || y1 === y2) return [];
      return [(x1 + (x2 - x1) * (row - y1) / (y2 - y1) - tile.x) / tile.width * 100];
    });
  };
  const above = edgesAtHeight(y - halfHeight);
  const below = edgesAtHeight(y + halfHeight);
  const left = Math.max(Math.min(...above), Math.min(...below)) + 2;
  const right = Math.min(Math.max(...above), Math.max(...below)) - 2;
  const inset = (right - left) * .25;
  const x = clamp(position?.x ?? (left + right) / 2, left + inset, right - inset);
  return { x, y, width: 2 * Math.min(x - left, right - x) };
}
