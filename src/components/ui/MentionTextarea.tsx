import React, { useMemo, useRef, useState } from 'react';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { cn } from '@/lib/utils';
import type { Profile } from '@/types/database';

interface MentionTextareaProps {
  value: string;
  onChange: (value: string) => void;
  profiles: Profile[];
  placeholder?: string;
  rows?: number;
  className?: string;
  id?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onPaste?: (e: React.ClipboardEvent<HTMLTextAreaElement>) => void;
  dropdownPosition?: 'top' | 'bottom';
}

export function MentionTextarea({
  value,
  onChange,
  profiles,
  placeholder,
  rows = 2,
  className,
  id,
  onKeyDown,
  onPaste,
  dropdownPosition = 'top',
}: MentionTextareaProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStartIdx, setMentionStartIdx] = useState<number>(-1);
  const [activeIndex, setActiveIndex] = useState(0);

  const suggestions = useMemo(() => {
    if (mentionQuery === null) return [];
    const q = mentionQuery.toLowerCase();
    return profiles
      .filter((p) => p.is_active && p.username.toLowerCase().includes(q))
      .slice(0, 6);
  }, [mentionQuery, profiles]);

  const detectMention = (text: string, cursorPos: number) => {
    const beforeCursor = text.slice(0, cursorPos);
    const match = beforeCursor.match(/(?:^|\s)@([^\s@]{0,40})$/);
    if (match) {
      const query = match[1];
      const atIdx = beforeCursor.lastIndexOf('@');
      setMentionQuery(query);
      setMentionStartIdx(atIdx);
      setActiveIndex(0);
    } else {
      setMentionQuery(null);
      setMentionStartIdx(-1);
    }
  };

  const insertMention = (profile: Profile) => {
    if (mentionStartIdx < 0) return;
    const el = textareaRef.current;
    const cursorPos = el?.selectionStart ?? value.length;
    const before = value.slice(0, mentionStartIdx);
    const after = value.slice(cursorPos);
    const inserted = `@${profile.username} `;
    const nextValue = `${before}${inserted}${after}`;
    onChange(nextValue);
    setMentionQuery(null);
    setMentionStartIdx(-1);

    requestAnimationFrame(() => {
      if (textareaRef.current) {
        const nextPos = before.length + inserted.length;
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextPos, nextPos);
      }
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextVal = e.target.value;
    onChange(nextVal);
    detectMention(nextVal, e.target.selectionStart ?? nextVal.length);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionQuery !== null && suggestions.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        const chosen = suggestions[activeIndex] ?? suggestions[0];
        if (chosen) insertMention(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionQuery(null);
        return;
      }
    }

    onKeyDown?.(e);
  };

  return (
    <div className="relative flex-1">
      <textarea
        ref={textareaRef}
        id={id}
        rows={rows}
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onPaste={onPaste}
        onClick={(e) => {
          const target = e.currentTarget;
          detectMention(target.value, target.selectionStart ?? target.value.length);
        }}
        placeholder={placeholder}
        className={cn(
          'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/10',
          className
        )}
      />

      {mentionQuery !== null && suggestions.length > 0 && (
        <div
          className={cn(
            'absolute left-0 z-50 w-64 bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden',
            dropdownPosition === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          )}
        >
          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-100">
            Mention teammate
          </div>
          <div className="max-h-48 overflow-y-auto py-1">
            {suggestions.map((p, idx) => (
              <button
                key={p.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertMention(p);
                }}
                className={cn(
                  'w-full px-2.5 py-1.5 flex items-center gap-2 text-left text-xs transition-colors',
                  idx === activeIndex ? 'bg-slate-100 text-slate-900' : 'text-slate-700 hover:bg-slate-50'
                )}
              >
                <UserAvatar username={p.username} avatarUrl={p.avatar_url} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{p.username}</div>
                  <div className="text-[10px] text-slate-400 capitalize">{p.role}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
