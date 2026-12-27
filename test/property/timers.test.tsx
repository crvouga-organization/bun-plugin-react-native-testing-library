/**
 * Properties of the timer shim and waitFor.
 */

import { describe, expect, test, jest } from "bun:test";
import { installJestShims } from "../../src/jest-shims.ts";
import { act, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { render, waitFor } from "@testing-library/react-native";

describe("property: fake timers", () => {
  test("the async fallback advances a sync-only timer implementation exactly once", async () => {
    // Bun 1.5 supplies a native async method. Exercise the fallback independently.
    const calls: number[] = [];
    const syncOnly = { advanceTimersByTime: (ms: number) => calls.push(ms) };
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, "jest");
    try {
      Object.defineProperty(globalThis, "jest", { configurable: true, writable: true, value: syncOnly });
      installJestShims();
      const patched = syncOnly as typeof syncOnly & { advanceTimersByTimeAsync(ms: number): Promise<void> };
      await patched.advanceTimersByTimeAsync(55);
      expect(calls).toEqual([55]);
    } finally {
      if (descriptor) Object.defineProperty(globalThis, "jest", descriptor);
      else Reflect.deleteProperty(globalThis, "jest");
    }
  });

  test("waitFor resolves after advancing fake timers", async () => {
    const delay = 50;
    jest.useFakeTimers();
    try {
      function Delayed() {
        const [ready, setReady] = useState(false);
        useEffect(() => {
          const t = setTimeout(() => setReady(true), delay);
          return () => clearTimeout(t);
        }, []);
        return <View testID="root">{ready ? <Text testID="ready">ok</Text> : <Text testID="pending">...</Text>}</View>;
      }

      const screen = await render(<Delayed />);
      expect(screen.queryByTestId("pending")).toBeTruthy();

      await act(async () => {
        const asyncAdvance = (jest as any).advanceTimersByTimeAsync as ((ms: number) => Promise<void>) | undefined;
        if (typeof asyncAdvance === "function") {
          await asyncAdvance(delay + 5);
        } else {
          jest.advanceTimersByTime(delay + 5);
        }
      });

      await waitFor(() => {
        expect(screen.queryByTestId("ready")).toBeTruthy();
      });
      screen.unmount();
    } finally {
      jest.useRealTimers();
    }
  });
});
