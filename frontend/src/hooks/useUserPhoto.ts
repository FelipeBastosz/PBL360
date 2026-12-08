import { useEffect, useState } from 'react';
import { ApiError } from '@/services/apiError';
import { userService } from '@/services/user.service';

// Photos are shared across every avatar of the same user (headers, side menu, lists),
// so a remount shows the photo at once instead of refetching it.
const loadedPhotos = new Map<string, Blob>();
const pendingPhotos = new Map<string, Promise<Blob>>();
// Many avatars ask for a photo without knowing whether it exists, so a 404 is remembered
// to avoid repeating the request on every mount. Other failures may be retried.
const missingPhotos = new Set<string>();
const userVersions = new Map<string, number>();
const listeners = new Set<() => void>();
let cacheGeneration = 0;

function bumpUserVersion(userId: string) {
  userVersions.set(userId, (userVersions.get(userId) ?? 0) + 1);
}

function getUserVersion(userId: string): number {
  return userVersions.get(userId) ?? 0;
}

function notifyListeners() {
  listeners.forEach((listener) => listener());
}

export function clearUserPhotoCache(userId?: string) {
  if (userId) {
    loadedPhotos.delete(userId);
    pendingPhotos.delete(userId);
    missingPhotos.delete(userId);
    bumpUserVersion(userId);
  } else {
    loadedPhotos.clear();
    pendingPhotos.clear();
    missingPhotos.clear();
    userVersions.clear();
    cacheGeneration += 1;
  }
  notifyListeners();
}

export function setUserPhotoCache(userId: string, blob: Blob | null) {
  if (blob) {
    loadedPhotos.set(userId, blob);
  } else {
    loadedPhotos.delete(userId);
  }
  pendingPhotos.delete(userId);
  missingPhotos.delete(userId);
  bumpUserVersion(userId);
  notifyListeners();
}

function isCurrentRequest(userId: string, generation: number, version: number): boolean {
  return generation === cacheGeneration && getUserVersion(userId) === version;
}

function isPhotoNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function loadPhoto(userId: string): Promise<Blob> | null {
  const pending = pendingPhotos.get(userId);
  if (pending) return pending;

  const request = userService.getPhoto(userId);
  if (!request || typeof request.then !== 'function') return null;

  const generation = cacheGeneration;
  const version = getUserVersion(userId);
  const tracked = request
    .then((blob) => {
      if (isCurrentRequest(userId, generation, version)) {
        loadedPhotos.set(userId, blob);
        notifyListeners();
      }
      return blob;
    })
    .catch((error: unknown) => {
      if (isPhotoNotFound(error) && isCurrentRequest(userId, generation, version)) {
        missingPhotos.add(userId);
      }
      throw error;
    })
    .finally(() => {
      if (pendingPhotos.get(userId) === tracked) pendingPhotos.delete(userId);
    });
  pendingPhotos.set(userId, tracked);
  return tracked;
}

export function useUserPhoto(userId: string | undefined, hasPhoto: boolean): Blob | null {
  const [, setRevision] = useState(0);
  const versionKey = userId ? `${cacheGeneration}:${getUserVersion(userId)}` : '';

  useEffect(() => {
    const onChange = () => setRevision((r) => r + 1);
    listeners.add(onChange);
    return () => {
      listeners.delete(onChange);
    };
  }, []);

  useEffect(() => {
    if (!userId || !hasPhoto) return;
    if (loadedPhotos.has(userId) || missingPhotos.has(userId)) return;
    loadPhoto(userId)?.catch(() => undefined);
  }, [userId, hasPhoto, versionKey]);

  if (!userId || !hasPhoto) return null;
  return loadedPhotos.get(userId) ?? null;
}
