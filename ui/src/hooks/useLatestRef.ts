import { useLayoutEffect, useRef } from "react";

/**
 * Returns a ref that always holds the latest `value`.
 *
 * Use it when an effect must call a function that is re-created on every
 * render (for example the helpers returned by useToken) without re-running
 * whenever that function's identity changes. The ref object itself is stable,
 * so listing it in a dependency array never re-triggers the effect.
 *
 * The ref is updated in a layout effect, which runs before any useEffect of
 * the same commit, so effects always see the current value.
 */
export function useLatestRef<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
