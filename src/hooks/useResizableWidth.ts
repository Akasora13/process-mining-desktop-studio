import { useState, useRef, useCallback, useEffect } from 'react';

export interface UseResizableWidthOptions {
  storageKey?: string;
  defaultWidth: number;
  minWidth?: number;
  maxWidth?: number;
  direction?: 'left' | 'right';
}

/**
 * Reusable hook for draggable horizontal sidebars and drawers.
 * Supports localStorage persistence, boundary clamping, and standard col-resize cursor.
 */
export function useResizableWidth(
  storageKeyOrOptions: string | UseResizableWidthOptions,
  defaultWidthParam = 420,
  minWidthParam = 280,
  maxWidthParam = 720,
  directionParam: 'left' | 'right' = 'left'
) {
  const options: UseResizableWidthOptions =
    typeof storageKeyOrOptions === 'string'
      ? {
          storageKey: storageKeyOrOptions,
          defaultWidth: defaultWidthParam,
          minWidth: minWidthParam,
          maxWidth: maxWidthParam,
          direction: directionParam,
        }
      : storageKeyOrOptions;

  const {
    storageKey,
    defaultWidth,
    minWidth = 280,
    maxWidth = 720,
    direction = 'left',
  } = options;

  const [width, setWidth] = useState<number>(() => {
    if (typeof window === 'undefined' || !storageKey) return defaultWidth;
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed = parseInt(saved, 10);
        if (Number.isFinite(parsed)) {
          return Math.max(minWidth, Math.min(maxWidth, parsed));
        }
      }
    } catch {
      // Fallback on storage read error
    }
    return defaultWidth;
  });

  const isResizingRef = useRef(false);
  const [isResizing, setIsResizing] = useState(false);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      isResizingRef.current = true;
      setIsResizing(true);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';

      const handleMouseMove = (moveEvent: MouseEvent) => {
        if (!isResizingRef.current) return;
        const rawWidth =
          direction === 'left'
            ? window.innerWidth - moveEvent.clientX
            : moveEvent.clientX;
        const clamped = Math.max(minWidth, Math.min(maxWidth, rawWidth));
        setWidth(clamped);
      };

      const handleMouseUp = () => {
        if (!isResizingRef.current) return;
        isResizingRef.current = false;
        setIsResizing(false);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        window.removeEventListener('mousemove', handleMouseMove);
        window.removeEventListener('mouseup', handleMouseUp);

        // Persist final width in localStorage
        if (storageKey) {
          try {
            setWidth((curr) => {
              localStorage.setItem(storageKey, String(curr));
              return curr;
            });
          } catch {
            // Ignore storage errors
          }
        }
      };

      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    },
    [direction, minWidth, maxWidth, storageKey]
  );

  useEffect(() => {
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, []);

  return {
    width,
    setWidth,
    isResizing,
    handleMouseDown,
    startResizing: handleMouseDown,
    resetWidth: () => {
      setWidth(defaultWidth);
      if (storageKey) {
        try {
          localStorage.removeItem(storageKey);
        } catch {
          // Ignore
        }
      }
    },
  };
}

export default useResizableWidth;
