import React from 'react';

export default function DeskLogo({ size = 38, showText = true, subtitle = 'by KapardinLabs', centered = false }) {
  return (
    <div className={`inline-flex items-center ${centered ? 'flex-col gap-2 text-center' : 'gap-2.5'}`}>
      <div
        className="flex items-center justify-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-white/15 shadow-[0_4px_14px_rgba(15,23,42,0.08)] flex-shrink-0"
        style={{ width: size, height: size }}
      >
        <svg
          width={Math.round(size * 0.62)}
          height={Math.round(size * 0.62)}
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M8.5 7H16.5C21.747 7 25.5 10.753 25.5 16C25.5 21.247 21.747 25 16.5 25H8.5"
            className="stroke-slate-900 dark:stroke-white"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 16H15.5"
            className="stroke-slate-900 dark:stroke-white"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
        </svg>
      </div>

      {showText && (
        <div className="leading-tight">
          <span className="block text-[17px] font-bold tracking-tight text-slate-900 dark:text-white">
            Desk
          </span>
          {subtitle && (
            <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {subtitle}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
