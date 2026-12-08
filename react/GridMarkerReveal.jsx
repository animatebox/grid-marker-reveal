"use client";

/**
 * AnimateBox.dev — Grid Marker Reveal (React)
 * https://animatebox.dev
 *
 * Thin client wrapper around createGridMarkerReveal. Mounts a full-viewport
 * checkerboard preloader with a growing FLIP progress marker, then a
 * horizontal tile collapse.
 *
 * © AnimateBox.dev — free / licensed use per product terms.
 */

import { useEffect, useRef } from "react";
import {
  createGridMarkerReveal,
  gridMarkerRevealDefaults,
} from "./grid-marker-reveal.js";
import "./GridMarkerReveal.css";

const DEFAULT_LABELS = gridMarkerRevealDefaults.progressLabels;
const DEFAULT_SCALES = gridMarkerRevealDefaults.markerScales;

/**
 * @param {{
 *   preloaderBg?: string,
 *   tileColor?: string,
 *   tileAltColor?: string,
 *   stopColor?: string,
 *   stopActiveColor?: string,
 *   markerBg?: string,
 *   markerFg?: string,
 *   gap?: string,
 *   progressLabels?: string[],
 *   finalContent?: string,
 *   markerScales?: number[],
 *   startDelay?: number,
 *   desktopMaxTile?: number,
 *   mobileMaxTile?: number,
 *   desktopBreakpoint?: number,
 *   firstStopOffset?: number,
 *   mobileFirstStopOffset?: number,
 *   fadeDuration?: number,
 *   hopDuration?: number,
 *   collapseDuration?: number,
 *   collapseDelay?: number,
 *   revealTitle?: string | HTMLElement | null,
 *   revealSubtitle?: string | HTMLElement | null,
 *   revealNav?: string | HTMLElement | HTMLElement[] | null,
 *   oncePerSession?: boolean,
 *   sessionKey?: string,
 *   forceMotion?: boolean,
 *   onComplete?: () => void,
 *   className?: string,
 * }} props
 */
export function GridMarkerReveal({
  preloaderBg = "#0b0b0c",
  tileColor = "#2e2e32",
  tileAltColor = "#3a3a40",
  stopColor = "#f3f1ec",
  stopActiveColor = "#8a8a90",
  markerBg = "#f3f1ec",
  markerFg = "#0b0b0c",
  gap = "2px",
  progressLabels = DEFAULT_LABELS,
  finalContent,
  markerScales = DEFAULT_SCALES,
  startDelay = 0.55,
  desktopMaxTile = 110,
  mobileMaxTile = 64,
  desktopBreakpoint = 1000,
  firstStopOffset = 4,
  mobileFirstStopOffset = 2,
  fadeDuration = 2.1,
  hopDuration = 0.75,
  collapseDuration = 0.85,
  collapseDelay = 0.35,
  revealTitle = null,
  revealSubtitle = null,
  revealNav = null,
  oncePerSession = false,
  sessionKey = "ab-grid-marker-reveal-done",
  forceMotion = false,
  onComplete,
  className = "",
} = {}) {
  const hostRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const labelsKey = Array.isArray(progressLabels)
    ? progressLabels.join("|")
    : "";
  const scalesKey = Array.isArray(markerScales) ? markerScales.join("|") : "";

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const instance = createGridMarkerReveal(host, {
      preloaderBg,
      tileColor,
      tileAltColor,
      stopColor,
      stopActiveColor,
      markerBg,
      markerFg,
      gap,
      progressLabels: labelsKey ? labelsKey.split("|") : DEFAULT_LABELS,
      finalContent,
      markerScales: scalesKey
        ? scalesKey.split("|").map((n) => Number(n))
        : DEFAULT_SCALES,
      startDelay,
      desktopMaxTile,
      mobileMaxTile,
      desktopBreakpoint,
      firstStopOffset,
      mobileFirstStopOffset,
      fadeDuration,
      hopDuration,
      collapseDuration,
      collapseDelay,
      revealTitle,
      revealSubtitle,
      revealNav,
      oncePerSession,
      sessionKey,
      forceMotion,
      onComplete: () => {
        onCompleteRef.current?.();
      },
    });

    return () => {
      instance.destroy();
    };
  }, [
    preloaderBg,
    tileColor,
    tileAltColor,
    stopColor,
    stopActiveColor,
    markerBg,
    markerFg,
    gap,
    labelsKey,
    finalContent,
    scalesKey,
    startDelay,
    desktopMaxTile,
    mobileMaxTile,
    desktopBreakpoint,
    firstStopOffset,
    mobileFirstStopOffset,
    fadeDuration,
    hopDuration,
    collapseDuration,
    collapseDelay,
    revealTitle,
    revealSubtitle,
    revealNav,
    oncePerSession,
    sessionKey,
    forceMotion,
  ]);

  const classes = ["ab-grid-marker-reveal-host", className]
    .filter(Boolean)
    .join(" ");

  return <div ref={hostRef} className={classes} />;
}

export default GridMarkerReveal;
