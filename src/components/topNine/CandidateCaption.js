import React, {useLayoutEffect, useRef, useState} from 'react';
import {captionPlacement} from './captionPosition';

const directions = {
  ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3],
};

export default function CandidateCaption({candidate, index, cards, editing, disabled, copy, onFocus, onName, onMove}) {
  const caption = useRef(null);
  const drag = useRef(null);
  const [halfHeight, setHalfHeight] = useState(9);
  const {x, y, width} = cards ? {} : captionPlacement(index, candidate.labelPosition, halfHeight);
  const style = cards ? undefined : {left: x + '%', top: y + '%', maxWidth: width + '%'};

  useLayoutEffect(() => {
    if (cards) return;
    const label = caption.current;
    const tile = label.closest('.tn-cell');
    function measure() {
      if (tile.clientHeight && label.offsetHeight) {
        setHalfHeight(label.offsetHeight / tile.clientHeight * 50);
      }
    }
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(label);
    observer.observe(tile);
    return () => observer.disconnect();
  }, [cards]);

  function start(event) {
    if (event.button !== 0 || !event.isPrimary) return;
    const rect = caption.current.closest('.tn-cell').getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    drag.current = {x, y, rect, startX: event.clientX, startY: event.clientY};
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function move(event) {
    const origin = drag.current;
    if (!origin || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const dx = event.clientX - origin.startX;
    const dy = event.clientY - origin.startY;
    if (Math.abs(dx) + Math.abs(dy) < 3) return;
    onMove({
      x: origin.x + dx / origin.rect.width * 100,
      y: origin.y + dy / origin.rect.height * 100,
    });
  }

  function keyMove(event) {
    if (!Object.prototype.hasOwnProperty.call(directions, event.key)) return;
    event.preventDefault();
    const [dx, dy] = directions[event.key];
    onMove({x: x + dx, y: y + dy});
  }

  return <div ref={caption} className={`tn-candidate-caption${cards ? '' : ' tn-caption-floated'}`} style={style}>
    {editing ? <>
      <div className="tn-caption-field">
        <span className="tn-caption-sizer" aria-hidden="true">{candidate.name || ' '}</span>
        <input className="tn-name-input" type="text" value={candidate.name || ''} maxLength={150}
          disabled={disabled} aria-label={`${copy.edit}: ${candidate.name || index + 1}`}
          title={copy.edit} onFocus={onFocus} onChange={event => onName(event.target.value)} />
      </div>
      {!cards && <button type="button" className="tn-caption-move" disabled={disabled}
        aria-label={`${copy.moveCandidateName}: ${candidate.name || index + 1}`}
        title={copy.moveCandidateName} onPointerDown={start} onPointerMove={move}
        onLostPointerCapture={() => { drag.current = null; }} onKeyDown={keyMove}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3" />
        </svg>
      </button>}
    </> : <span className="tn-name" title={candidate.name}>{candidate.name}</span>}
  </div>;
}
