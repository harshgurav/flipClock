import React, { useEffect, useRef, useState } from 'react';

function FlipCard({ digit, badge = '' }) {
  const [current, setCurrent] = useState(digit);
  const [previous, setPrevious] = useState(digit);
  const [flipping, setFlipping] = useState(false);
  const timeoutRef = useRef(null);

  useEffect(() => {
    if (digit !== current) {
      setPrevious(current);
      setCurrent(digit);
      setFlipping(true);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      timeoutRef.current = setTimeout(() => {
        setFlipping(false);
        setPrevious(digit);
      }, 500);
    }
    return () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, [digit, current]);

  return (
    <div className="flip-card">
      {badge && <span className="flip-card-meridiem">{badge}</span>}

      {/* Static Top Half */}
      <div className="flip-half flip-half--top">
        <span className="flip-digit">{current}</span>
      </div>

      {/* Static Bottom Half */}
      <div className="flip-half flip-half--bottom">
        <span className="flip-digit">{flipping ? previous : current}</span>
      </div>

      {/* Animated Folding Flaps */}
      {flipping && (
        <>
          <div key={`t-${current}-${previous}`} className="flip-flap flip-flap--top">
            <span className="flip-digit">{previous}</span>
          </div>
          <div key={`b-${current}-${previous}`} className="flip-flap flip-flap--bottom">
            <span className="flip-digit">{current}</span>
          </div>
        </>
      )}

      <div className="flip-crease" />
    </div>
  );
}

export default function FlipClockFace({
  hoursStr,
  minutesStr,
  secondsStr,
  showHours = true,
  showSeconds = true,
  ampm = '',
  zoneLabel = '',
  vertical = false
}) {
  const pairCount = (showHours ? 1 : 0) + 1 + (showSeconds ? 1 : 0);

  return (
    <div
      className={`flip-clock-stage flip-clock-stage--rows-${pairCount} ${
        vertical ? 'flip-clock-stage--vertical' : 'flip-clock-stage--horizontal'
      }`}
      aria-live="off"
    >
      {zoneLabel && <div className="flip-zone-caption">{zoneLabel}</div>}

      <div className={`flip-clock-row ${vertical ? 'is-vertical' : 'is-horizontal'}`}>
        {showHours && (
          <>
            <div className="flip-pair">
              <FlipCard digit={hoursStr[0]} badge={ampm} />
              <FlipCard digit={hoursStr[1]} />
            </div>
            {!vertical && (
              <div className="flip-colon" aria-hidden="true">
                <span />
                <span />
              </div>
            )}
          </>
        )}

        <div className="flip-pair">
          <FlipCard digit={minutesStr[0]} />
          <FlipCard digit={minutesStr[1]} />
        </div>

        {showSeconds && (
          <>
            {!vertical && (
              <div className="flip-colon" aria-hidden="true">
                <span />
                <span />
              </div>
            )}
            <div className="flip-pair">
              <FlipCard digit={secondsStr[0]} />
              <FlipCard digit={secondsStr[1]} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
