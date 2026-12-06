import React from 'react';

export const PropertyCardSkeleton: React.FC = () => (
  <div
    aria-hidden="true"
    className="bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col"
  >
    <div className="aspect-[4/3] skeleton-box w-full" />
    <div className="p-3.5 sm:p-4 space-y-2.5">
      <div className="flex items-baseline gap-2">
        <div className="h-5 w-24 rounded-md skeleton-box" />
        <div className="h-3 w-10 rounded-md skeleton-box" />
      </div>
      <div className="h-4 w-4/5 rounded-md skeleton-box" />
      <div className="h-3 w-3/5 rounded-md skeleton-box" />
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-3 w-7 rounded skeleton-box" />
          <div className="h-3 w-7 rounded skeleton-box" />
          <div className="h-3 w-7 rounded skeleton-box" />
        </div>
        <div className="h-3 w-12 rounded skeleton-box" />
      </div>
    </div>
  </div>
);

export const SocialPostSkeleton: React.FC = () => (
  <div
    aria-hidden="true"
    className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-5 space-y-3"
  >
    <div className="flex items-start gap-3">
      <div className="w-10 h-10 rounded-full skeleton-box shrink-0" />
      <div className="flex-1 space-y-2 pt-0.5">
        <div className="flex items-center justify-between gap-2">
          <div className="space-y-1.5 flex-1">
            <div className="h-3.5 w-44 rounded skeleton-box" />
            <div className="h-3 w-32 rounded skeleton-box" />
          </div>
          <div className="h-6 w-16 rounded-full skeleton-box shrink-0" />
        </div>
        <div className="space-y-2 pt-1">
          <div className="h-3.5 w-full rounded skeleton-box" />
          <div className="h-3.5 w-11/12 rounded skeleton-box" />
          <div className="h-3.5 w-2/3 rounded skeleton-box" />
        </div>
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
          <div className="h-4 w-10 rounded skeleton-box" />
          <div className="h-4 w-10 rounded skeleton-box" />
          <div className="h-4 w-10 rounded skeleton-box" />
          <div className="h-4 w-6 rounded skeleton-box" />
          <div className="h-4 w-10 rounded skeleton-box" />
        </div>
      </div>
    </div>
  </div>
);

export const ProfileHeaderSkeleton: React.FC = () => (
  <div aria-hidden="true" className="space-y-5">
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="h-48 skeleton-box" />
      <div className="px-5 sm:px-8 py-5 space-y-4">
        <div className="grid grid-cols-3 gap-4 max-w-md mx-auto">
          <div className="h-10 rounded-xl skeleton-box" />
          <div className="h-10 rounded-xl skeleton-box" />
          <div className="h-10 rounded-xl skeleton-box" />
        </div>
        <div className="h-4 w-3/4 mx-auto rounded skeleton-box" />
        <div className="h-10 w-56 mx-auto rounded-full skeleton-box" />
      </div>
    </div>
    <SocialPostSkeleton />
    <SocialPostSkeleton />
  </div>
);

export const RequestListSkeleton: React.FC<{ count?: number }> = ({ count = 2 }) => (
  <div aria-hidden="true" className="space-y-4">
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2 flex-1">
            <div className="h-4 w-36 rounded skeleton-box" />
            <div className="h-5 w-3/4 rounded skeleton-box" />
            <div className="h-3.5 w-1/2 rounded skeleton-box" />
          </div>
          <div className="space-y-1.5 w-28">
            <div className="h-4 w-full rounded skeleton-box" />
            <div className="h-3 w-3/4 ml-auto rounded skeleton-box" />
          </div>
        </div>
        <div className="h-14 w-full rounded-xl skeleton-box" />
      </div>
    ))}
  </div>
);
