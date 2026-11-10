import React, { useState, useRef } from 'react';
import {
  Send,
  Layers,
  History,
  Plus,
  Search,
  Check,
  Film,
  Link2,
  Upload,
  Trash2,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Clapperboard,
  LayoutList,
  MousePointerClick,
} from 'lucide-react';
import {
  CTA_OPTIONS,
  CtaType,
  FacebookPage,
  PagePublishResult,
  PlacementType,
  PublishHistoryItem,
} from './types';
import { publishFeedVideo, publishReelVideo } from './services/facebookApi';
import { PageManagerModal } from './components/PageManagerModal';
import { LivePreview } from './components/LivePreview';

type ActiveTab = 'compose' | 'pages' | 'history';

const QUICK_HASHTAGS = ['#xuhuong', '#reels', '#review', '#khuyenmai', '#muasam'];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('compose');
  const [pages, setPages] = useState<FacebookPage[]>(() => {
    try {
      const saved = localStorage.getItem('pageflow_pages');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [selectedPageIds, setSelectedPageIds] = useState<string[]>([]);
  const [pageSearch, setPageSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Composer state
  const [placement, setPlacement] = useState<PlacementType>('both');
  const [content, setContent] = useState('');
  const [videoSourceMode, setVideoSourceMode] = useState<'file' | 'url'>('file');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState('');
  const [ctaType, setCtaType] = useState<CtaType>('LEARN_MORE');
  const [ctaLink, setCtaLink] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Publishing state
  const DAILY_POST_LIMIT = 25;
  const [autoRewriteContent, setAutoRewriteContent] = useState<boolean>(true);
  const [originalContentPageIds, setOriginalContentPageIds] = useState<string[]>([]);
  const [aiVariations, setAiVariations] = useState<Record<string, string>>({});
  const [isRewritingAi, setIsRewritingAi] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [delayPreset, setDelayPreset] = useState<'safe' | 'normal' | 'fast'>('safe');
  const [countdownSeconds, setCountdownSeconds] = useState<number>(0);
  const [isPublishing, setIsPublishing] = useState(false);
  const [publishResults, setPublishResults] = useState<PagePublishResult[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [history, setHistory] = useState<PublishHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('pageflow_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const savePages = (nextPages: FacebookPage[]) => {
    setPages(nextPages);
    localStorage.setItem('pageflow_pages', JSON.stringify(nextPages));
  };

  const handleAddPages = (incoming: FacebookPage[]) => {
    const merged = [...pages];
    const newlySelected: string[] = [];
    for (const p of incoming) {
      const idx = merged.findIndex((existing) => existing.id === p.id);
      if (idx >= 0) {
        merged[idx] = p;
      } else {
        merged.push(p);
      }
      newlySelected.push(p.id);
    }
    savePages(merged);
    setSelectedPageIds((prev) => Array.from(new Set([...prev, ...newlySelected])));
  };

  const handleRemovePage = (id: string) => {
    savePages(pages.filter((p) => p.id !== id));
    setSelectedPageIds((prev) => prev.filter((pid) => pid !== id));
  };

  const togglePageSelection = (id: string) => {
    setSelectedPageIds((prev) =>
      prev.includes(id) ? prev.filter((pid) => pid !== id) : [...prev, id]
    );
  };

  const filteredPages = pages.filter(
    (p) =>
      p.name.toLowerCase().includes(pageSearch.toLowerCase()) ||
      p.id.includes(pageSearch)
  );

  const selectedPages = pages.filter((p) => selectedPageIds.includes(p.id));
  const activeCta = CTA_OPTIONS.find((c) => c.value === ctaType);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setVideoFile(file);
      setFormError(null);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith('video/')) {
      setVideoFile(file);
      setVideoSourceMode('file');
      setFormError(null);
    }
  };

  const handleGenerateAiVariations = async (): Promise<Record<string, string> | null> => {
    setAiError(null);
    const pagesToRewrite = selectedPages.filter(
      (p) => !originalContentPageIds.includes(p.id)
    );
    if (!content.trim()) {
      setAiError('Vui lòng nhập nội dung gốc trước khi viết lại bằng AI.');
      return null;
    }
    if (pagesToRewrite.length === 0) {
      setAiError('Tất cả Fanpage đã chọn đều đang đặt chế độ giữ content gốc.');
      return null;
    }

    setIsRewritingAi(true);
    try {
      const rewriteRes = await fetch('/api/ai/rewrite-content', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          content,
          count: pagesToRewrite.length,
        }),
      });
      const rewriteData = await rewriteRes.json();
      if (!rewriteRes.ok || !Array.isArray(rewriteData.variations)) {
        throw new Error(rewriteData.error || 'Không thể viết lại nội dung bằng AI.');
      }

      const nextMap: Record<string, string> = {};
      pagesToRewrite.forEach((p, idx) => {
        nextMap[p.id] = rewriteData.variations[idx] || content;
      });
      setAiVariations(nextMap);
      return nextMap;
    } catch (err: any) {
      setAiError(err.message || 'Lỗi kết nối AI viết lại nội dung.');
      return null;
    } finally {
      setIsRewritingAi(false);
    }
  };

  const handlePublishAll = async () => {
    setFormError(null);

    if (selectedPages.length === 0) {
      setFormError('Vui lòng chọn ít nhất 1 Fanpage để đăng bài.');
      return;
    }

    const hasVideo =
      (videoSourceMode === 'file' && videoFile !== null) ||
      (videoSourceMode === 'url' && videoUrl.trim().length > 0);

    if (!hasVideo) {
      setFormError('Vui lòng tải lên hoặc dán đường dẫn video.');
      return;
    }

    if (activeCta?.requiresUrl && !ctaLink.trim()) {
      setFormError(`Vui lòng nhập đường dẫn đích cho nút "${activeCta.label}".`);
      return;
    }

    const tasks: Array<{ page: FacebookPage; target: 'feed' | 'reels' }> = [];
    for (const page of selectedPages) {
      if (placement === 'feed' || placement === 'both') {
        tasks.push({ page, target: 'feed' });
      }
      if (placement === 'reels' || placement === 'both') {
        tasks.push({ page, target: 'reels' });
      }
    }

    const initialResults: PagePublishResult[] = tasks.map((t) => ({
      pageId: t.page.id,
      pageName: t.page.name,
      placement: t.target,
      status: 'pending',
    }));

    setPublishResults(initialResults);
    setIsPublishing(true);

    // Tự động viết lại content cho từng Page (trừ các Page được chọn giữ content gốc)
    let pageContentMap: Record<string, string> = { ...aiVariations };
    const pagesToRewrite = selectedPages.filter(
      (p) => !originalContentPageIds.includes(p.id)
    );
    const needsGeneration = pagesToRewrite.some((p) => !pageContentMap[p.id]);
    if (autoRewriteContent && content.trim() && pagesToRewrite.length > 0 && selectedPages.length > 1 && needsGeneration) {
      setIsPublishing(true);
      const generated = await handleGenerateAiVariations();
      if (generated) {
        pageContentMap = { ...pageContentMap, ...generated };
      }
    }

    const finalResults = [...initialResults];

    for (let i = 0; i < tasks.length; i++) {
      const { page, target } = tasks[i];
      finalResults[i] = { ...finalResults[i], status: 'publishing' };
      setPublishResults([...finalResults]);

      const pagePayload = {
        content: pageContentMap[page.id] ?? content,
        videoUrl: videoSourceMode === 'url' ? videoUrl : '',
        videoFile: videoSourceMode === 'file' ? videoFile : null,
        placement,
        ctaType,
        ctaLink,
      };

      try {
        const res =
          target === 'feed'
            ? await publishFeedVideo(page, pagePayload)
            : await publishReelVideo(page, pagePayload);

        finalResults[i] = {
          ...finalResults[i],
          status: 'success',
          postId: res.id,
        };
      } catch (err: any) {
        finalResults[i] = {
          ...finalResults[i],
          status: 'error',
          errorMessage: err.message || 'Đăng bài thất bại',
        };
      }
      setPublishResults([...finalResults]);

      // Giãn cách thời gian giữa các lần đăng để tránh bị Facebook đánh dấu spam
      if (i < tasks.length - 1) {
        const [minSec, maxSec] =
          delayPreset === 'safe'
            ? [15, 30]
            : delayPreset === 'normal'
            ? [5, 10]
            : [2, 3];
        const waitSec =
          Math.floor(Math.random() * (maxSec - minSec + 1)) + minSec;
        for (let s = waitSec; s > 0; s--) {
          setCountdownSeconds(s);
          await new Promise((r) => setTimeout(r, 1000));
        }
        setCountdownSeconds(0);
      }
    }

    const historyEntry: PublishHistoryItem = {
      id: `${Date.now()}`,
      createdAt: new Date().toISOString(),
      content: content.slice(0, 120),
      placement,
      ctaType,
      ctaLink,
      videoName: videoFile?.name || videoUrl || 'Video',
      results: finalResults,
    };

    const nextHistory = [historyEntry, ...history].slice(0, 50);
    setHistory(nextHistory);
    localStorage.setItem('pageflow_history', JSON.stringify(nextHistory));
    setIsPublishing(false);
  };

  return (
    <div className="flex min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-slate-200 px-6">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            PageFlow
          </span>
        </div>

        <nav className="flex-1 space-y-1 p-4">
          <button
            type="button"
            onClick={() => setActiveTab('compose')}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'compose'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Send className="h-4 w-4 shrink-0" />
            <span>Soạn &amp; Đăng bài</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pages')}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'pages'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-3">
              <Layers className="h-4 w-4 shrink-0" />
              <span>Quản lý Fanpage</span>
            </span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {pages.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
              activeTab === 'history'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-3">
              <History className="h-4 w-4 shrink-0" />
              <span>Lịch sử đăng</span>
            </span>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {history.length}
            </span>
          </button>
        </nav>

        <div className="border-t border-slate-200 p-4">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Kết nối Fanpage</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="flex h-16 items-center justify-between gap-8 border-b border-slate-200 bg-white px-6">
          <div className="flex items-center gap-6">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 lg:hidden">
              PageFlow
            </span>
            <div className="hidden items-center gap-2 text-sm text-slate-500 sm:flex">
              <span>Không gian làm việc</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900">
                {activeTab === 'compose' && 'Đăng bài & Reels đa Fanpage'}
                {activeTab === 'pages' && 'Danh sách Fanpage đã kết nối'}
                {activeTab === 'history' && 'Lịch sử xuất bản'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Thêm Fanpage</span>
            </button>
          </div>
        </header>

        {/* Mobile Nav */}
        <div className="flex border-b border-slate-200 bg-white px-4 py-2 lg:hidden">
          <div className="grid w-full grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setActiveTab('compose')}
              className={`rounded-md py-1.5 text-xs font-medium ${
                activeTab === 'compose' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Đăng bài
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pages')}
              className={`rounded-md py-1.5 text-xs font-medium ${
                activeTab === 'pages' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Fanpage ({pages.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`rounded-md py-1.5 text-xs font-medium ${
                activeTab === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Lịch sử
            </button>
          </div>
        </div>

        {/* Viewport */}
        <main className="flex-1 p-6">
          {activeTab === 'compose' && (
            <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Left Column: Composer */}
              <div className="space-y-6 xl:col-span-7">
                {/* 1. Chọn Fanpage */}
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">
                        1. Chọn Fanpage đăng bài
                      </h2>
                      <p className="text-xs text-slate-500">
                        Đã chọn{' '}
                        <span className="font-mono font-semibold text-blue-600 tabular-nums">
                          {selectedPageIds.length}
                        </span>{' '}
                        / {pages.length} Fanpage
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedPageIds(pages.map((p) => p.id))}
                        className="text-xs font-medium text-blue-600 hover:text-blue-700"
                      >
                        Chọn tất cả
                      </button>
                      <span className="text-slate-300">|</span>
                      <button
                        type="button"
                        onClick={() => setSelectedPageIds([])}
                        className="text-xs font-medium text-slate-500 hover:text-slate-700"
                      >
                        Bỏ chọn
                      </button>
                    </div>
                  </div>

                  {pages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
                      <Layers className="mb-2 h-6 w-6 text-slate-400" />
                      <p className="text-sm font-medium text-slate-700">
                        Chưa có Fanpage nào được kết nối
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Thêm Page ID + Page Access Token hoặc nhập hàng loạt bằng User Token.
                      </p>
                      <button
                        type="button"
                        onClick={() => setIsModalOpen(true)}
                        className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Kết nối Fanpage ngay
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="relative mb-3">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="text"
                          value={pageSearch}
                          onChange={(e) => setPageSearch(e.target.value)}
                          placeholder="Tìm theo tên Fanpage hoặc Page ID..."
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                        />
                      </div>

                      <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                        {filteredPages.map((page) => {
                          const isSelected = selectedPageIds.includes(page.id);
                          return (
                            <button
                              key={page.id}
                              type="button"
                              onClick={() => togglePageSelection(page.id)}
                              className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors ${
                                isSelected
                                  ? 'border-blue-600 bg-blue-50/60'
                                  : 'border-slate-200 bg-white hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <div
                                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                                    isSelected
                                      ? 'border-blue-600 bg-blue-600 text-white'
                                      : 'border-slate-300 bg-white'
                                  }`}
                                >
                                  {isSelected && <Check className="h-3 w-3 stroke-[2.5]" />}
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-slate-900">
                                    {page.name}
                                  </p>
                                  <p className="truncate font-mono text-[11px] text-slate-500">
                                    ID: {page.id}
                                  </p>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2.5">
                                {isSelected && autoRewriteContent && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setOriginalContentPageIds((prev) =>
                                        prev.includes(page.id)
                                          ? prev.filter((id) => id !== page.id)
                                          : [...prev, page.id]
                                      );
                                    }}
                                    className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                                      originalContentPageIds.includes(page.id)
                                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                                        : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-700'
                                    }`}
                                  >
                                    {originalContentPageIds.includes(page.id)
                                      ? 'Đang giữ gốc'
                                      : 'Giữ content gốc'}
                                  </button>
                                )}
                                <span className="shrink-0 text-[11px] text-slate-500">
                                  {page.category}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </section>

                {/* 2. Vị trí đăng */}
                <section className="rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-3 text-sm font-semibold text-slate-900">
                    2. Vị trí đăng bài
                  </h2>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setPlacement('feed')}
                      className={`flex items-center gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                        placement === 'feed'
                          ? 'border-blue-600 bg-blue-50/60 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <LayoutList className="h-4 w-4 shrink-0 text-blue-600" />
                      <div>
                        <p className="text-xs font-semibold">Bảng tin (Feed)</p>
                        <p className="text-[11px] text-slate-500">Bài viết video chuẩn</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPlacement('reels')}
                      className={`flex items-center gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                        placement === 'reels'
                          ? 'border-blue-600 bg-blue-50/60 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Clapperboard className="h-4 w-4 shrink-0 text-blue-600" />
                      <div>
                        <p className="text-xs font-semibold">Reels (9:16)</p>
                        <p className="text-[11px] text-slate-500">Video ngắn dọc</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setPlacement('both')}
                      className={`flex items-center gap-2.5 rounded-lg border p-3 text-left transition-colors ${
                        placement === 'both'
                          ? 'border-blue-600 bg-blue-50/60 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <Film className="h-4 w-4 shrink-0 text-blue-600" />
                      <div>
                        <p className="text-xs font-semibold">Cả hai vị trí</p>
                        <p className="text-[11px] text-slate-500">Feed + Reels cùng lúc</p>
                      </div>
                    </button>
                  </div>
                </section>

                {/* 3. Video & Nội dung */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      3. Video &amp; Nội dung bài viết
                    </h2>
                    <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setVideoSourceMode('file')}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          videoSourceMode === 'file'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Tải video lên
                      </button>
                      <button
                        type="button"
                        onClick={() => setVideoSourceMode('url')}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                          videoSourceMode === 'url'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Dán link video
                      </button>
                    </div>
                  </div>

                  {videoSourceMode === 'file' ? (
                    <div
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={handleDrop}
                      onClick={() => fileInputRef.current?.click()}
                      className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center transition-colors hover:border-blue-500 hover:bg-blue-50/30"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="video/mp4,video/quicktime,video/webm"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <Upload className="mb-2 h-6 w-6 text-slate-400" />
                      {videoFile ? (
                        <div>
                          <p className="text-xs font-semibold text-slate-900">
                            {videoFile.name}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {(videoFile.size / (1024 * 1024)).toFixed(2)} MB · Nhấn để đổi video
                          </p>
                        </div>
                      ) : (
                        <div>
                          <p className="text-xs font-medium text-slate-700">
                            Kéo thả video vào đây hoặc nhấn để chọn file
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500">
                            Hỗ trợ MP4, MOV, WebM
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <div className="relative">
                        <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="url"
                          value={videoUrl}
                          onChange={(e) => setVideoUrl(e.target.value)}
                          placeholder="https://cdn.example.com/video-quang-cao.mp4"
                          className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        Dán đường dẫn trực tiếp tới file video (.mp4 / .mov) có thể truy cập công khai.
                      </p>
                    </div>
                  )}

                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="text-xs font-medium text-slate-700">
                        Nội dung (Caption)
                      </label>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {content.length} ký tự
                      </span>
                    </div>
                    <textarea
                      rows={5}
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                      placeholder="Nhập nội dung bài viết, mô tả sản phẩm hoặc lời kêu gọi hành động..."
                      className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                    />
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-slate-500">Chèn nhanh:</span>
                      {QUICK_HASHTAGS.map((tag) => (
                        <button
                          key={tag}
                          type="button"
                          onClick={() =>
                            setContent((prev) => (prev ? `${prev} ${tag}` : tag))
                          }
                          className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                        >
                          {tag}
                        </button>
                      ))}
                    </div>

                    <div className="mt-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                        <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={autoRewriteContent}
                            onChange={(e) => setAutoRewriteContent(e.target.checked)}
                            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                          />
                          <span>
                            Tự động viết lại content khác nhau cho từng Page (giữ nguyên mã SP cuối bài)
                          </span>
                        </label>
                        {autoRewriteContent && (
                          <button
                            type="button"
                            disabled={isRewritingAi}
                            onClick={handleGenerateAiVariations}
                            className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
                          >
                            {isRewritingAi ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin" />
                                <span>Đang viết lại...</span>
                              </>
                            ) : (
                              <span>Viết lại bằng AI ngay</span>
                            )}
                          </button>
                        )}
                      </div>

                      {aiError && (
                        <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>{aiError}</span>
                        </div>
                      )}

                      {autoRewriteContent && Object.keys(aiVariations).length > 0 && (
                        <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
                          <p className="text-[11px] font-semibold text-slate-700">
                            Nội dung AI đã tạo cho từng Fanpage:
                          </p>
                          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                            {selectedPages.map((p) => {
                              const isOriginal = originalContentPageIds.includes(p.id);
                              const text = isOriginal ? content : aiVariations[p.id];
                              if (!text) return null;
                              return (
                                <div
                                  key={p.id}
                                  className="rounded-md border border-slate-100 bg-slate-50 p-2 text-xs"
                                >
                                  <p className="mb-1 font-semibold text-slate-800">
                                    {p.name}{' '}
                                    <span className="font-normal text-slate-500">
                                      ({isOriginal ? 'Giữ content gốc' : 'Đã viết lại bằng AI'})
                                    </span>
                                  </p>
                                  <p className="whitespace-pre-wrap text-slate-600">{text}</p>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* 4. Nút hành động dưới bài viết (CTA) */}
                <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <MousePointerClick className="h-4 w-4 text-blue-600" />
                    <h2 className="text-sm font-semibold text-slate-900">
                      4. Nút hành động dưới bài viết (CTA)
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-slate-700">
                        Loại nút hiển thị
                      </label>
                      <select
                        value={ctaType}
                        onChange={(e) => setCtaType(e.target.value as CtaType)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        {CTA_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {(activeCta?.requiresUrl || ctaType === 'MESSAGE_PAGE') && (
                      <div>
                        <label className="mb-1.5 block text-xs font-medium text-slate-700">
                          {ctaType === 'MESSAGE_PAGE'
                            ? 'Link Messenger (tùy chọn)'
                            : 'Đường dẫn đích khi nhấn nút'}
                        </label>
                        <input
                          type="text"
                          value={ctaLink}
                          onChange={(e) => setCtaLink(e.target.value)}
                          placeholder={activeCta?.placeholder}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
                        />
                      </div>
                    )}
                  </div>
                </section>

                {formError && (
                  <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-xs text-red-700">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Publish Button */}
                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    disabled={isPublishing}
                    onClick={handlePublishAll}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:opacity-60"
                  >
                    {isPublishing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Đang đăng lên {selectedPages.length} Fanpage...</span>
                      </>
                    ) : (
                      <>
                        <Send className="h-4 w-4" />
                        <span>
                          Đăng ngay lên {selectedPages.length} Fanpage
                        </span>
                      </>
                    )}
                  </button>
                </div>

                {/* Live Publishing Progress */}
                {publishResults.length > 0 && (
                  <section className="rounded-xl border border-slate-200 bg-white p-5">
                    <h3 className="mb-3 text-sm font-semibold text-slate-900">
                      Tiến trình xuất bản
                    </h3>
                    <div className="divide-y divide-slate-100">
                      {publishResults.map((item, idx) => (
                        <div
                          key={`${item.pageId}-${item.placement}-${idx}`}
                          className="flex items-center justify-between py-2.5 text-xs"
                        >
                          <div className="min-w-0 pr-3">
                            <p className="truncate font-medium text-slate-900">
                              {item.pageName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Vị trí: {item.placement === 'feed' ? 'Bảng tin' : 'Reels'}
                              {item.postId ? ` · ID: ${item.postId}` : ''}
                            </p>
                            {item.errorMessage && (
                              <p className="mt-0.5 text-[11px] text-red-600">
                                {item.errorMessage}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0">
                            {item.status === 'pending' && (
                              <span className="text-slate-400">Chờ xử lý</span>
                            )}
                            {item.status === 'publishing' && (
                              <span className="inline-flex items-center gap-1.5 text-blue-600">
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                Đang đăng
                              </span>
                            )}
                            {item.status === 'success' && (
                              <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Thành công
                              </span>
                            )}
                            {item.status === 'error' && (
                              <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                                <AlertCircle className="h-3.5 w-3.5" />
                                Lỗi
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>

              {/* Right Column: Live Preview */}
              <div className="xl:col-span-5">
                <div className="sticky top-6">
                  <LivePreview
                    selectedPages={selectedPages}
                    content={content}
                    videoUrl={videoSourceMode === 'url' ? videoUrl : ''}
                    videoFile={videoSourceMode === 'file' ? videoFile : null}
                    placement={placement}
                    ctaType={ctaType}
                    ctaLink={ctaLink}
                  />
                </div>
              </div>
            </div>
          )}

          {activeTab === 'pages' && (
            <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Fanpage đã kết nối
                  </h2>
                  <p className="text-xs text-slate-500">
                    Quản lý danh sách Page ID và Page Access Token lưu cục bộ trên trình duyệt.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm Fanpage
                </button>
              </div>

              {pages.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    Chưa có Fanpage nào
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Nhấn "Thêm Fanpage" để kết nối bằng Access Token.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-500">
                      <tr>
                        <th className="px-6 py-3 font-medium">Tên Fanpage</th>
                        <th className="px-6 py-3 font-medium">Page ID</th>
                        <th className="px-6 py-3 font-medium">Danh mục</th>
                        <th className="px-6 py-3 text-right font-medium">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {pages.map((page) => (
                        <tr key={page.id} className="hover:bg-slate-50">
                          <td className="px-6 py-3.5 font-medium text-slate-900">
                            {page.name}
                          </td>
                          <td className="px-6 py-3.5 font-mono text-slate-600">
                            {page.id}
                          </td>
                          <td className="px-6 py-3.5 text-slate-500">
                            {page.category}
                          </td>
                          <td className="px-6 py-3.5 text-right">
                            <button
                              type="button"
                              onClick={() => handleRemovePage(page.id)}
                              className="inline-flex items-center gap-1 rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              aria-label="Xóa Fanpage"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-6 py-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Lịch sử đăng bài
                </h2>
              </div>

              {history.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    Chưa có lịch sử đăng bài
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Các chiến dịch đăng bài lên nhiều Fanpage sẽ hiển thị tại đây.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {history.map((item) => {
                    const successCount = item.results.filter(
                      (r) => r.status === 'success'
                    ).length;
                    return (
                      <div key={item.id} className="px-6 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900">
                            {item.videoName}
                          </p>
                          <span className="font-mono text-[11px] text-slate-500">
                            {new Date(item.createdAt).toLocaleString('vi-VN')}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                          {item.content || '(Không có nội dung)'}
                        </p>
                        <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-500">
                          <span>
                            Vị trí:{' '}
                            {item.placement === 'both'
                              ? 'Feed + Reels'
                              : item.placement === 'reels'
                              ? 'Reels'
                              : 'Bảng tin'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Thành công:{' '}
                            <span className="font-mono font-semibold text-emerald-600 tabular-nums">
                              {successCount}/{item.results.length}
                            </span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      <PageManagerModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAddPages={handleAddPages}
      />
    </div>
  );
}
