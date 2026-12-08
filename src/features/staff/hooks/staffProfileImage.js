import { useEffect, useState } from 'react';
import { staffApi } from '../api/staffApi.js';
import { createObjectUrlLease } from '../utils/objectUrlLease.js';

export function profileImageKey(staffId, imageReference) {
  return imageReference ? `${staffId}:${imageReference}` : null;
}

export function discardStaffProfileImage(lease, imageResult, url) {
  if (imageResult?.url !== url) return imageResult;
  lease.dispose();
  return null;
}

export function shouldDisplayStaffImage(url, imageKey, failedImageKey) {
  return Boolean(url) && imageKey !== failedImageKey;
}

export function useStaffProfileImage(staffId, imageReference, { api = staffApi, withAccessToken } = {}) {
  const [lease] = useState(() => createObjectUrlLease());
  const [imageResult, setImageResult] = useState(null);
  const imageKey = profileImageKey(staffId, imageReference);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    lease.dispose();
    if (!imageReference) return () => controller.abort();

    void withAccessToken(
      (accessToken, signal) => api.getStaffImage(staffId, { accessToken, signal }),
      { signal: controller.signal },
    ).then((blob) => {
      if (active && !controller.signal.aborted) setImageResult({ key: imageKey, url: lease.replace(blob) });
    }).catch(() => {
      // An unavailable private image uses the visual placeholder without surfacing an unrelated list error.
    });

    return () => {
      active = false;
      controller.abort();
      lease.dispose();
    };
  }, [api, imageKey, imageReference, lease, staffId, withAccessToken]);

  const imageUrl = imageResult?.key === imageKey ? imageResult.url : null;
  const discardImage = (url) => {
    setImageResult((current) => discardStaffProfileImage(lease, current, url));
  };
  return { imageKey, imageUrl, discardImage };
}
