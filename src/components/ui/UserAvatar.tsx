import { cn } from '@/lib/utils';

interface UserAvatarProps {
  username: string;
  avatarUrl?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'h-4 w-4 text-[9px]',
  sm: 'h-6 w-6 text-[10px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-16 w-16 text-lg',
};

export function UserAvatar({
  username,
  avatarUrl,
  size = 'md',
  className,
}: UserAvatarProps) {
  const initials = username.trim().slice(0, 2).toUpperCase() || 'U';

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={username}
        className={cn(
          'rounded-full object-cover border border-slate-200 shrink-0',
          SIZE_CLASSES[size],
          className
        )}
      />
    );
  }

  return (
    <span
      className={cn(
        'rounded-full bg-slate-900 text-white font-semibold flex items-center justify-center shrink-0',
        SIZE_CLASSES[size],
        className
      )}
    >
      {initials}
    </span>
  );
}
