import collageLayout from './collageLayout.js';
import {normalizeCaptionPosition} from './core';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function captionPlacement(index, savedPosition, cards) {
  const position = normalizeCaptionPosition(savedPosition);
  if (cards) {
    const x = clamp(position?.x ?? 50, 25, 75);
    return { x, y: clamp(position?.y ?? 93, 8, 93), width: Math.min(x, 100 - x) * 2 - 4 };
  }

  const tile = collageLayout.layouts[index];
  const y = clamp(position?.y ?? (tile.caption[1] - tile.y) / tile.height * 100, 17, 83);
  const edgesAtHeight = height => {
    const row = tile.y + height / 100 * tile.height;
    return tile.points.flatMap(([x1, y1], i) => {
      const [x2, y2] = tile.points[(i + 1) % tile.points.length];
      if (row < Math.min(y1, y2) || row > Math.max(y1, y2) || y1 === y2) return [];
      return [(x1 + (x2 - x1) * (row - y1) / (y2 - y1) - tile.x) / tile.width * 100];
    });
  };
  const above = edgesAtHeight(y - 12);
  const below = edgesAtHeight(y + 12);
  const left = Math.max(Math.min(...above), Math.min(...below)) + 3;
  const right = Math.min(Math.max(...above), Math.max(...below)) - 3;
  const inset = (right - left) * .24;
  const x = clamp(position?.x ?? (tile.caption[0] - tile.x) / tile.width * 100, left + inset, right - inset);
  return { x, y, width: Math.min(80, 2 * Math.min(x - left, right - x)) };
}
