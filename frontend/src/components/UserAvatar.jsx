import { useState } from "react";
import { UserRound } from "lucide-react";
import "./user-avatar.css";


export function UserAvatar({ user, size = 32 }) {
  const src = user?.image || null;
  
  return <AvatarInner key={src ?? "none"} src={src} name={user?.name} size={size} />;
}

function AvatarInner({ src, name, size }) {
  const [failed, setFailed] = useState(false);
  const showPhoto = src && !failed;

  return (
    <span className="user-avatar" style={{ width: size, height: size }} data-photo={showPhoto || undefined}>
      {showPhoto ? (
        
        <img
          src={src}
          alt={name ? `${name}'s profile photo` : "Profile photo"}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <UserRound size={Math.round(size * 0.56)} strokeWidth={1.75} aria-label="Default profile picture" />
      )}
    </span>
  );
}
