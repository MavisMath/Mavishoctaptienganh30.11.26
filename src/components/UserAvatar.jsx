import React, { useEffect, useState } from 'react';
import { UserRound } from 'lucide-react';

export function UserAvatar({ photoURL, displayName, size = 'md' }) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoURL]);

  const dims =
    size === 'lg'
      ? 'w-16 h-16 text-xl'
      : size === 'sm'
        ? 'w-7 h-7 text-xs'
        : 'w-9 h-9 text-sm';

  const initial = String(displayName || 'M')
    .trim()
    .charAt(0)
    .toUpperCase();

  if (photoURL && !imgFailed) {
    return (
      <img
        src={photoURL}
        alt={displayName || 'Avatar'}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} rounded-full object-cover border-2 border-[#E08A95] bg-[#FADADD] shrink-0`}
      />
    );
  }

  return (
    <span
      className={`${dims} rounded-full bg-gradient-to-br from-[#FADADD] to-[#FFE28A] border-2 border-[#E08A95] text-[#5C4033] font-display font-black inline-flex items-center justify-center shrink-0 select-none`}
    >
      {initial || <UserRound className="w-4 h-4" />}
    </span>
  );
}

export default UserAvatar;
