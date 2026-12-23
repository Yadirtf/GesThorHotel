import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { usePausaSinUso } from './use-pausa-sin-uso';

describe('pausa sin uso', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
  const pasar = (ms: number) => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };
  const tocar = () => {
    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
    });
  };

  it('se detiene si nadie toca, y con un toque sigue y se pone al día', () => {
    const alVolver = vi.fn();
    const { result } = renderHook(() => usePausaSinUso(1000, alVolver));
    pasar(900);
    tocar();
    pasar(900);
    expect(result.current).toBe(false);
    expect(alVolver).not.toHaveBeenCalled();
    pasar(100);
    expect(result.current).toBe(true);
    tocar();
    expect(result.current).toBe(false);
    expect(alVolver).toHaveBeenCalledOnce();
    pasar(1000);
    expect(result.current).toBe(true);
  });
});
