import { useState } from 'react';
import { shouldDisplayStaffImage, useStaffProfileImage } from '../hooks/staffProfileImage.js';

function staffInitials(fullName) {
  return String(fullName || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('') || '?';
}

export default function StaffAvatar({ staff, withAccessToken, alt = '' }) {
  const { imageKey, imageUrl, discardImage } = useStaffProfileImage(staff.staffId, staff.image, { withAccessToken });
  const [failedImageKey, setFailedImageKey] = useState(null);

  if (shouldDisplayStaffImage(imageUrl, imageKey, failedImageKey)) {
    return (
      <img
        className="avatar staff-avatar-image"
        src={imageUrl}
        alt={alt}
        onError={() => {
          setFailedImageKey(imageKey);
          discardImage(imageUrl);
        }}
      />
    );
  }

  return (
    <span className="avatar" aria-hidden="true">
      {staffInitials(staff.fullName)}
    </span>
  );
}
