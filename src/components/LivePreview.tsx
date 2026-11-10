import React, { useState, useEffect } from 'react';
import { ThumbsUp, MessageCircle, Share2, Globe, Film, Play, ExternalLink } from 'lucide-react';
import { CTA_OPTIONS, CtaType, FacebookPage, PlacementType } from '../types';

interface LivePreviewProps {
  selectedPages: FacebookPage[];
  content: string;
  videoUrl: string;
  videoFile: File | null;
  placement: PlacementType;
  ctaType: CtaType;
  ctaLink: string;
}

export const LivePreview: React.FC<LivePreviewProps> = ({
  selectedPages,
  content,
  videoUrl,
  videoFile,
  placement,
  ctaType,
  ctaLink,
}) => {
  const [previewMode, setPreviewMode] = useState<'feed' | 'reels'>(
    placement === 'reels' ? 'reels' : 'feed'
  );
  const [objectUrl, setObjectUrl] = useState<string | null>(null);

  useEffect(() => {
    if (placement === 'reels') setPreviewMode('reels');
    if (placement === 'feed') setPreviewMode('feed');
  }, [placement]);

  useEffect(() => {
    if (videoFile) {
      const url = URL.createObjectURL(videoFile);
      setObjectUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setObjectUrl(null);
  }, [videoFile]);

  const activeVideoSrc = objectUrl || videoUrl.trim() || null;
  const displayPageName = selectedPages[0]?.name || 'Tên Fanpage của bạn';
  const ctaOption = CTA_OPTIONS.find((c) => c.value === ctaType);

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <span className="text-xs font-semibold text-slate-900">
          Xem trước hiển thị
        </span>
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setPreviewMode('feed')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              previewMode === 'feed'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Bảng tin
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode('reels')}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              previewMode === 'reels'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Reels (9:16)
          </button>
        </div>
      </div>

      <div className="p-4">
        {previewMode === 'feed' ? (
          <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            {/* Page Header */}
            <div className="flex items-center gap-2.5 p-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                {displayPageName.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">
                  {displayPageName}
                </p>
                <div className="flex items-center gap-1 text-[11px] text-slate-500">
                  <span>Vừa xong</span>
                  <span aria-hidden="true">·</span>
                  <Globe className="h-3 w-3" />
                </div>
              </div>
            </div>

            {/* Caption */}
            <div className="px-3 pb-2.5 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap break-words">
              {content.trim() || (
                <span className="text-slate-400">
                  Nội dung bài viết sẽ hiển thị ở đây...
                </span>
              )}
            </div>

            {/* Video Area */}
            <div className="relative aspect-video w-full bg-slate-950 flex items-center justify-center">
              {activeVideoSrc ? (
                <video
                  src={activeVideoSrc}
                  controls
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-500">
                  <Film className="h-8 w-8 stroke-[1.5]" />
                  <span className="text-xs">Chưa có video được chọn</span>
                </div>
              )}
            </div>

            {/* CTA Bar below post */}
            {ctaOption && ctaOption.value !== 'NONE' && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-3 py-2.5">
                <div className="min-w-0 pr-3">
                  <p className="truncate text-[11px] uppercase tracking-wide text-slate-500">
                    {(() => {
                      const trimmed = ctaLink.trim();
                      if (!trimmed) {
                        return ctaType === 'MESSAGE_PAGE'
                          ? `m.me/${selectedPages[0]?.id || 'page'}`
                          : 'lien-ket-dich.com';
                      }
                      try {
                        return new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`).hostname;
                      } catch {
                        return trimmed;
                      }
                    })()}
                  </p>
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {displayPageName}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-900 whitespace-nowrap">
                  {ctaOption.fbLabel}
                  <ExternalLink className="h-3 w-3" />
                </span>
              </div>
            )}

            {/* Reactions */}
            <div className="grid grid-cols-3 border-t border-slate-100 px-2 py-1.5 text-xs font-medium text-slate-500">
              <div className="flex items-center justify-center gap-1.5 py-1.5">
                <ThumbsUp className="h-3.5 w-3.5" />
                <span>Thích</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 py-1.5">
                <MessageCircle className="h-3.5 w-3.5" />
                <span>Bình luận</span>
              </div>
              <div className="flex items-center justify-center gap-1.5 py-1.5">
                <Share2 className="h-3.5 w-3.5" />
                <span>Chia sẻ</span>
              </div>
            </div>
          </div>
        ) : (
          /* Reels 9:16 Preview */
          <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 text-white shadow-sm">
            <div className="relative aspect-[9/16] w-full flex items-center justify-center bg-slate-900">
              {activeVideoSrc ? (
                <video
                  src={activeVideoSrc}
                  controls
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center gap-2 text-slate-500">
                  <Play className="h-9 w-9 stroke-[1.5]" />
                  <span className="text-xs">Video Reels 9:16</span>
                </div>
              )}

              {/* Bottom Scrim Overlay */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3.5 pt-12">
                <div className="mb-2 flex items-center gap-2">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-[10px] font-semibold text-white">
                    {displayPageName.slice(0, 2).toUpperCase()}
                  </div>
                  <span className="truncate text-xs font-semibold text-white">
                    {displayPageName}
                  </span>
                </div>
                <p className="line-clamp-2 text-xs leading-snug text-slate-200">
                  {content.trim() || 'Nội dung mô tả Reels...'}
                </p>
                {ctaOption && ctaOption.value !== 'NONE' && (
                  <div className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white">
                    <span>{ctaOption.fbLabel}</span>
                    <ExternalLink className="h-3 w-3" />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
