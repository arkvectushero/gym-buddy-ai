// Standalone stand-ins for `@hatch/space-sdk/client`.
//
// The Muse build resolves `@hatch/space-sdk/client` to the real SDK. The
// public static build (client/build-standalone.mjs) aliases that import to
// this file instead, so the same client source bundles and runs with no
// Muse runtime present:
//
//  - `createActionClient` returns the on-device action implementation
//    (standalone/local-api.ts) — same action names and response shapes,
//    persisted in browser localStorage.
//  - `SafeAreaTopScrim` renders a safe-area spacer with the given colour.
//  - `fileToBase64` reads the picked file in the browser; large photos are
//    downscaled to JPEG first so on-device photo storage stays feasible.
//
// (The standalone entry, client/standalone/main.tsx, creates its own
// QueryClient — the shared client source in client/src/main.tsx and its
// SDK-provided `spaceQueryClient` are only used by the Muse build. These
// shim files live outside client/src on purpose: they are sources of the
// standalone build only, never of the Muse artifact build.)

import type { CSSProperties } from "react";
import { localApi } from "./local-api";

export function createActionClient<TActions>(): TActions {
  return localApi as unknown as TActions;
}

export type ApiRequest<T, K extends keyof T> = T[K] extends (
  args: infer A,
) => unknown
  ? A
  : never;
export type ApiResponse<T, K extends keyof T> = T[K] extends (
  args: never,
) => Promise<infer R>
  ? R
  : never;

export function SafeAreaTopScrim({
  backgroundColor,
}: {
  backgroundColor?: string;
}) {
  const style: CSSProperties = {
    height: "env(safe-area-inset-top, 0px)",
    backgroundColor,
  };
  return <div aria-hidden="true" style={style} />;
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read the file."));
    reader.readAsDataURL(blob);
  });
}

async function downscaleToJpeg(
  file: File,
  maxDim: number,
): Promise<{ dataBase64: string; mimeType: string } | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return null;
    ctx2d.drawImage(bitmap, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
    const comma = dataUrl.indexOf(",");
    if (comma < 0) return null;
    return { dataBase64: dataUrl.slice(comma + 1), mimeType: "image/jpeg" };
  } catch {
    return null;
  }
}

/**
 * Mirrors the SDK helper's contract: resolves to `{ dataBase64, mimeType }`
 * for a user-picked file. Files up to ~1.5 MB pass through untouched; larger
 * images are downscaled (longest side 1280px, JPEG) so a daily photo fits
 * comfortably in browser storage.
 */
export async function fileToBase64(
  file: File,
): Promise<{ dataBase64: string; mimeType: string }> {
  if (file.size > 1_500_000 && file.type.startsWith("image/")) {
    const scaled = await downscaleToJpeg(file, 1280);
    if (scaled) return scaled;
  }
  const dataUrl = await readAsDataUrl(file);
  const comma = dataUrl.indexOf(",");
  if (comma < 0) throw new Error("Could not read the picked file.");
  return { dataBase64: dataUrl.slice(comma + 1), mimeType: file.type };
}
