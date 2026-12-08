"use client";

import { useEffect, useRef, useState } from "react";
import { isFinalOrderStatus, type TrackingSnapshot } from "@/lib/customer-order-tracking";
import { orderStatusLabels } from "@/components/order-presentation";

const pollDelay = 25_000;
const maxDelay = 120_000;

export function useOrderStatus(orderNumber: string, initial: TrackingSnapshot) {
  const [snapshot, setSnapshot] = useState(initial);
  const [refreshing, setRefreshing] = useState(false);
  const [feedback, setFeedback] = useState({ message: "", error: false });
  const [unavailable, setUnavailable] = useState(false);
  const latest = useRef(initial);
  const manualRefresh = useRef<() => void>(() => {});

  useEffect(() => {
    let disposed = false;
    let accessLost = false;
    let failures = 0;
    let blockedUntil = 0;
    let timer: number | undefined;
    let active: AbortController | undefined;

    function stopTimer() {
      window.clearTimeout(timer);
    }

    function schedule(delay: number) {
      stopTimer();
      if (!document.hidden && !accessLost && !isFinalOrderStatus(latest.current.status)) {
        timer = window.setTimeout(() => void refresh(false), Math.max(delay, blockedUntil - Date.now()));
      }
    }

    async function refresh(manual: boolean) {
      if (disposed || active || accessLost || document.hidden) return;
      if (!manual && isFinalOrderStatus(latest.current.status)) return;
      if (Date.now() < blockedUntil) {
        schedule(0);
        return;
      }
      stopTimer();
      const controller = new AbortController();
      active = controller;
      const timeout = window.setTimeout(() => controller.abort(), 10_000);
      if (manual) setRefreshing(true);
      try {
        const response = await fetch(`/order-confirmation/${orderNumber}/status`, {
          cache: "no-store",
          credentials: "same-origin",
          signal: controller.signal,
        });
        if (disposed) return;
        if (response.status === 404) {
          accessLost = true;
          setUnavailable(true);
          setFeedback({ message: "Order tracking access is unavailable. Open the confirmation link in the browser used at checkout.", error: true });
          return;
        }
        if (response.status === 429) {
          const seconds = Number(response.headers.get("Retry-After")) || 60;
          blockedUntil = Date.now() + seconds * 1000;
          throw new Error("rate limit");
        }
        if (!response.ok) throw new Error("status unavailable");
        const next: TrackingSnapshot = await response.json();
        if (disposed) return;
        const changed = next.status !== latest.current.status;
        const recovered = failures > 0;
        failures = 0;
        latest.current = next;
        setSnapshot(next);
        if (changed || manual || recovered) {
          setFeedback({
            message: changed ? `Order status updated to ${orderStatusLabels[next.status]}.` : "Order status is up to date.",
            error: false,
          });
        }
      } catch {
        if (disposed) return;
        failures += 1;
        setFeedback({
          message: manual && isFinalOrderStatus(latest.current.status)
            ? "Couldn’t refresh the status. You can try again shortly."
            : "Couldn’t refresh the status. Automatic updates will try again.",
          error: true,
        });
      } finally {
        window.clearTimeout(timeout);
        active = undefined;
        if (!disposed) {
          setRefreshing(false);
          schedule(Math.min(maxDelay, pollDelay * 2 ** failures));
        }
      }
    }

    function onVisibilityChange() {
      if (document.hidden) stopTimer();
      else void refresh(false);
    }

    manualRefresh.current = () => void refresh(true);
    document.addEventListener("visibilitychange", onVisibilityChange);
    schedule(pollDelay);
    return () => {
      disposed = true;
      stopTimer();
      active?.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [orderNumber]);

  return { snapshot, refreshing, feedback, unavailable, refresh: () => manualRefresh.current() };
}
