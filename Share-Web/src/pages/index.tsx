import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@heroui/react/card";
import { Button } from "@heroui/react/button";
import { Input } from "@heroui/react/input";
import { TextField } from "@heroui/react/textfield";
import { Avatar } from "@heroui/react/avatar";
import { Skeleton } from "@heroui/react/skeleton";
import { Modal } from "@heroui/react/modal";
import { motion, AnimatePresence } from "motion/react";
import {
  Search,
  Megaphone,
  Download,
  Heart,
  MessageCircle,
  Sparkles,
  CalendarCheck,
  CalendarPlus,
  LayoutGrid,
  Globe,
  Plus,
  Atom,
  Coffee,
  Binary,
  Cpu,
  Monitor,
  BookOpen,
  BookMarked,
  FolderOpen,
  Upload,
  ChevronLeft,
  ChevronRight,
  Flame,
  X,
} from "lucide-react";

import DefaultLayout from "@/layouts/default";
import api from "@/utils/api";
import { useAuth } from "@/contexts/AuthContext";
import { toastError, toastSuccess } from "@/utils/toast";
import { EmptyState } from "@/components/page-loader";
import { FileIcon, getDisplayFileName } from "@/components/file-icon";
import { formatFileSize, formatDate, avatarUrl } from "@/utils/format";

interface Category {
  id: number;
  name: string;
  icon: string;
}

interface FileItem {
  id: number;
  name: string;
  description: string;
  category: string;
  icon: string;
  file_size: number;
  file_type?: string;
  uploader_name: string;
  uploader_avatar: string;
  download_count: number;
  like_count: number;
  comment_count: number;
  created_at: string;
}

interface Announcement {
  id: number;
  title: string;
  content: string;
  copyable_text?: string;
  image_url?: string;
  created_at?: string;
}

const RECOMMENDATION_CATEGORY_ID = -1;

export default function IndexPage() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [signedToday, setSignedToday] = useState<boolean | null>(null);
  const [signing, setSigning] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<number>>(new Set());
  const [searchSuggestions, setSearchSuggestions] = useState<FileItem[]>([]);
  const [searchSuggestLoading, setSearchSuggestLoading] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [slideIndex, setSlideIndex] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  useEffect(() => {
    fetchCategories();
    fetchAnnouncement();
  }, []);

  useEffect(() => {
    fetchFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory]);

  useEffect(() => {
    const keyword = searchQuery.trim();

    if (!keyword) {
      setSearchSuggestions([]);
      setSearchSuggestLoading(false);

      return;
    }

    const timer = window.setTimeout(() => {
      fetchSearchSuggestions(keyword);
    }, 300);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  useEffect(() => {
    if (!user) {
      setSignedToday(null);
      setLikedIds(new Set());

      return;
    }
    fetchSignInStatus();
    fetchLikedIds();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const fetchCategories = async () => {
    try {
      const { data } = await api.get("/categories/");
      setCategories(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchAnnouncement = async () => {
    try {
      const { data } = await api.get("/admin/announcements/public");
      setAnnouncements(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchFiles = async () => {
    setLoading(true);
    try {
      if (selectedCategory === RECOMMENDATION_CATEGORY_ID) {
        const { data } = await api.get("/recommendations/files", {
          params: { top_k: 50 },
        });

        setFiles(Array.isArray(data) ? data : []);

        return;
      }

      const params: Record<string, unknown> = { limit: 50 };
      if (selectedCategory) params.category_id = selectedCategory;
      const { data } = await api.get("/files/", { params });
      setFiles(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      fetchFiles();

      return;
    }
    setLoading(true);
    try {
      const { data } =
        selectedCategory === RECOMMENDATION_CATEGORY_ID
          ? await api.get("/recommendations/files", {
              params: { query: searchQuery, top_k: 50 },
            })
          : await api.get("/files/", {
              params: { search: searchQuery, limit: 50 },
            });

      setFiles(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const fetchSearchSuggestions = async (keyword: string) => {
    setSearchSuggestLoading(true);
    try {
      const { data } = await api.get("/recommendations/files", {
        params: { query: keyword, top_k: 6 },
      });

      setSearchSuggestions(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
      setSearchSuggestions([]);
    } finally {
      setSearchSuggestLoading(false);
    }
  };

  const clearSearchSuggestions = () => {
    setSearchSuggestions([]);
    setSearchSuggestLoading(false);
  };

  const fetchSignInStatus = async () => {
    try {
      const { data } = await api.get("/points/sign-in/status");

      setSignedToday(Boolean(data?.signed_today));
    } catch (e) {
      console.error(e);
    }
  };

  const fetchLikedIds = async () => {
    try {
      const { data } = await api.get("/files/liked-ids");

      setLikedIds(new Set(data as number[]));
    } catch (e) {
      console.error(e);
    }
  };

  const handleSignIn = async () => {
    if (!user) {
      navigate("/login");

      return;
    }
    if (signedToday) return;
    setSigning(true);
    try {
      const { data } = await api.post("/points/sign-in");
      const points =
        (data?.points_earned ?? data?.points ?? data?.total_points) as
          | number
          | undefined;

      toastSuccess(
        points ? `签到成功，积分 +${points}` : data?.message || "签到成功",
      );
      setSignedToday(true);
      refreshUser();
    } catch (err) {
      toastError(err, "签到失败");
    } finally {
      setSigning(false);
    }
  };

  const featuredFiles = useMemo(() => {
    if (!files.length) return [];
    return [...files]
      .sort((a, b) => (b.download_count || 0) - (a.download_count || 0))
      .slice(0, 5);
  }, [files]);

  useEffect(() => {
    setSlideIndex(0);
  }, [featuredFiles.length]);

  useEffect(() => {
    if (featuredFiles.length <= 1 || carouselPaused) return;
    const timer = window.setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % featuredFiles.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [featuredFiles.length, carouselPaused]);

  const activeSlide = featuredFiles[slideIndex] || null;

  const quickActions = (
    <div className="flex items-center gap-2">
      <Button
        size="sm"
        variant="primary"
        onPress={() => navigate(user ? "/upload" : "/login")}
      >
        <Upload className="h-3.5 w-3.5" strokeWidth={2} />
        <span>上传资料</span>
      </Button>
      {user && (
        <Button
          aria-label={signedToday ? "今日已签到" : "每日签到"}
          className="relative"
          isDisabled={signedToday === true || signing}
          size="sm"
          variant="outline"
          onPress={handleSignIn}
        >
          {signedToday ? (
            <CalendarCheck className="h-3.5 w-3.5 text-emerald-500" strokeWidth={2} />
          ) : (
            <CalendarPlus className="h-3.5 w-3.5" strokeWidth={2} />
          )}
          <span className="hidden sm:inline">
            {signedToday ? "已签到" : "签到"}
          </span>
          {signedToday === false && (
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-amber-500" />
          )}
        </Button>
      )}
      {announcements.length > 0 && (
        <Button
          aria-label="查看公告"
          className="relative"
          size="sm"
          variant="outline"
          onPress={() => setAnnouncementOpen(true)}
        >
          <Megaphone className="h-3.5 w-3.5" strokeWidth={2} />
          <span className="hidden sm:inline">
            公告{announcements.length > 1 ? `(${announcements.length})` : ""}
          </span>
          <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-rose-500" />
        </Button>
      )}
    </div>
  );

  return (
    <DefaultLayout>
      <div className="space-y-6">
        {/* 顶部热门资料轮播滑块（无资料时不显示） */}
        {loading || activeSlide ? (
          <motion.section
            animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--shadow-sm)] sm:p-5"
            initial={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.35 }}
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
          >
            <div className="pointer-events-none absolute -right-14 -top-14 h-44 w-44 rounded-full bg-primary/10 blur-3xl" />

            {/* 顶部栏：轮播标签 + 快捷操作 */}
            <div className="relative mb-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary">
                <Flame className="h-3.5 w-3.5" strokeWidth={2.2} />
                <span>精选资料轮播</span>
                {featuredFiles.length > 0 && (
                  <span className="ml-1 tabular-nums text-primary/70">
                    {slideIndex + 1}/{featuredFiles.length}
                  </span>
                )}
              </div>
              {quickActions}
            </div>

            {/* 轮播主体 */}
            {loading ? (
              <div className="flex items-center gap-4 rounded-xl border border-[var(--border)] bg-default-50/50 p-4 dark:bg-default-100/10">
                <Skeleton className="h-12 w-12 shrink-0 rounded-xl" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-1/2 rounded" />
                  <Skeleton className="h-3 w-3/4 rounded" />
                </div>
              </div>
            ) : activeSlide ? (
              <div className="relative flex items-center gap-2">
                {featuredFiles.length > 1 && (
                  <button
                    aria-label="上一条资料"
                    className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-background/80 text-default-500 transition-colors hover:border-primary/40 hover:text-foreground sm:flex"
                    type="button"
                    onClick={() =>
                      setSlideIndex(
                        (prev) => (prev - 1 + featuredFiles.length) % featuredFiles.length,
                      )
                    }
                  >
                    <ChevronLeft className="h-4 w-4" strokeWidth={2} />
                  </button>
                )}

                <div className="min-w-0 flex-1 overflow-hidden">
                  <AnimatePresence mode="wait">
                    <motion.button
                      key={activeSlide.id}
                      animate={{ opacity: 1, x: 0 }}
                      className="group flex w-full cursor-pointer flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-default-50/60 p-4 text-left transition-colors hover:border-primary/30 hover:bg-default-50 dark:bg-default-100/10 dark:hover:bg-default-100/20 sm:flex-row sm:items-center"
                      exit={{ opacity: 0, x: -16 }}
                      initial={{ opacity: 0, x: 16 }}
                      transition={{ duration: 0.25 }}
                      type="button"
                      onClick={() => navigate(`/file/${activeSlide.id}`)}
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <FileIcon
                          className="shrink-0"
                          fileName={activeSlide.name}
                          fileType={activeSlide.file_type}
                          size={44}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary sm:text-base">
                              {getDisplayFileName(activeSlide.name, activeSlide.file_type)}
                            </h2>
                            {activeSlide.category && (
                              <span className="shrink-0 rounded-md bg-default-100 px-1.5 py-0.5 text-[10px] font-medium text-default-600 dark:bg-default-100/20">
                                {activeSlide.category}
                              </span>
                            )}
                          </div>
                          <p className="mt-1 line-clamp-1 text-xs text-default-500">
                            {activeSlide.description || "点击查看资料详情与首页 PDF 在线预览"}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 text-xs text-default-500 sm:pl-4">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-background/80 px-2 py-1 tabular-nums">
                          <Download className="h-3.5 w-3.5 text-primary" strokeWidth={2} />
                          {activeSlide.download_count}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-lg bg-background/80 px-2 py-1 tabular-nums">
                          <Heart className="h-3.5 w-3.5 text-rose-500" strokeWidth={2} />
                          {activeSlide.like_count}
                        </span>
                        <span className="hidden rounded-lg bg-background/80 px-2 py-1 text-[11px] tabular-nums md:inline">
                          {formatFileSize(activeSlide.file_size)}
                        </span>
                      </div>
                    </motion.button>
                  </AnimatePresence>
                </div>

                {featuredFiles.length > 1 && (
                  <button
                    aria-label="下一条资料"
                    className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-background/80 text-default-500 transition-colors hover:border-primary/40 hover:text-foreground sm:flex"
                    type="button"
                    onClick={() =>
                      setSlideIndex((prev) => (prev + 1) % featuredFiles.length)
                    }
                  >
                    <ChevronRight className="h-4 w-4" strokeWidth={2} />
                  </button>
                )}
              </div>
            ) : null}

            {/* 轮播指示点 */}
            {featuredFiles.length > 1 && (
              <div className="mt-3 flex items-center justify-center gap-1.5">
                {featuredFiles.map((item, idx) => (
                  <button
                    key={item.id}
                    aria-label={`切换到第 ${idx + 1} 条资料`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === slideIndex
                        ? "w-5 bg-primary"
                        : "w-1.5 bg-default-300 hover:bg-default-400 dark:bg-default-200/30"
                    }`}
                    type="button"
                    onClick={() => setSlideIndex(idx)}
                  />
                ))}
              </div>
            )}
          </motion.section>
        ) : (
          <div className="flex justify-end">{quickActions}</div>
        )}

        <Modal isOpen={announcementOpen} onOpenChange={setAnnouncementOpen}>
          <Modal.Backdrop>
            <Modal.Container placement="center" size="lg">
              <Modal.Dialog aria-label="平台公告">
                <Modal.Body className="max-h-[76vh] overflow-y-auto px-6 pb-2 pt-6 sm:px-8">
                  <div className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-gradient-to-br from-default-50 via-background to-default-100/60 p-5 dark:from-default-100/10 dark:via-background dark:to-default-100/5">
                    <div className="pointer-events-none absolute -right-14 -top-14 h-36 w-36 rounded-full bg-primary/10 blur-2xl" />
                    <div className="pointer-events-none absolute -bottom-16 left-10 h-32 w-32 rounded-full bg-rose-500/10 blur-2xl" />
                    <div className="relative flex items-start gap-4">
                      <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-2xl bg-foreground text-background shadow-lg shadow-foreground/10">
                        <Megaphone className="h-6 w-6" strokeWidth={2} />
                      </span>
                      <div>
                        <Modal.Heading className="text-lg font-semibold tracking-tight text-foreground">
                          平台公告
                        </Modal.Heading>
                        <p className="mt-1 text-xs leading-relaxed text-default-500">
                          共 {announcements.length} 条公告
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="relative mt-6 pl-6">
                    <div className="absolute bottom-2 left-[11px] top-2 w-px bg-gradient-to-b from-primary/70 via-default-300 to-transparent dark:via-default-100/30" />
                    <div className="space-y-5">
                      {announcements.map((item, index) => (
                        <article key={item.id} className="relative">
                          <span className="absolute -left-6 top-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-primary text-[10px] font-semibold text-primary-foreground shadow-md shadow-primary/20">
                            {index + 1}
                          </span>
                          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5">
                            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                              <h3 className="text-base font-semibold leading-relaxed text-foreground">
                                {item.title || `公告 ${index + 1}`}
                              </h3>
                              {item.created_at && (
                                <span className="inline-flex shrink-0 items-center rounded-full bg-default-100 px-2.5 py-1 text-[11px] font-medium text-default-500 dark:bg-default-100/20">
                                  {formatDate(item.created_at)}
                                </span>
                              )}
                            </div>
                            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-default-700">
                              {item.content}
                            </p>
                            {item.image_url && (
                              <img
                                alt={item.title || "公告图片"}
                                className="mt-4 max-h-80 w-full rounded-xl border border-[var(--border)] object-contain"
                                src={item.image_url}
                              />
                            )}
                            {item.copyable_text && (
                              <div className="mt-4 rounded-xl border border-dashed border-default-300 bg-default-50/80 p-3 text-xs leading-relaxed text-default-600 dark:border-default-100/30 dark:bg-default-100/10">
                                <p className="mb-1 font-medium text-default-700">可复制内容</p>
                                <p className="whitespace-pre-wrap break-words">{item.copyable_text}</p>
                              </div>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                </Modal.Body>
                <Modal.Footer className="flex justify-end gap-2 px-6 pb-6 pt-2">
                  <Button
                    size="sm"
                    variant="primary"
                    onPress={() => setAnnouncementOpen(false)}
                  >
                    我知道了
                  </Button>
                </Modal.Footer>
              </Modal.Dialog>
            </Modal.Container>
          </Modal.Backdrop>
        </Modal>

        {/* 搜索栏 */}
        <div className="flex items-center gap-2.5 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-2 shadow-[var(--shadow-sm)]">
          <TextField className="flex-1" fullWidth>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-default-400"
                strokeWidth={2}
              />
              <Input
                aria-label="搜索资料"
                className="border-none bg-transparent pl-10 pr-8 shadow-none focus:ring-0"
                placeholder="搜索课程名、试卷、复习资料关键词..."
                type="search"
                value={searchQuery}
                onBlur={() => window.setTimeout(() => setSearchFocused(false), 160)}
                onChange={(e) => {
                  const value = e.target.value;
                  setSearchQuery(value);
                  if (!value.trim()) clearSearchSuggestions();
                }}
                onFocus={() => setSearchFocused(true)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    setSearchFocused(false);
                    clearSearchSuggestions();
                    handleSearch();
                  }
                }}
              />
              {searchQuery && (
                <button
                  aria-label="清空搜索"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-default-400 transition-colors hover:bg-default-100 hover:text-foreground"
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    clearSearchSuggestions();
                    fetchFiles();
                  }}
                >
                  <X className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              )}
              {searchFocused && searchQuery.trim() && (
                <div className="absolute left-0 right-0 top-[calc(100%+0.5rem)] z-30 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-lg)] backdrop-blur-xl">
                  <div className="flex items-center gap-1.5 border-b border-[var(--border)] px-3 py-2 text-[11px] font-medium text-default-500">
                    <Sparkles className="h-3.5 w-3.5 text-primary" strokeWidth={2.4} />
                    <span>智能推荐</span>
                    {searchSuggestLoading && <span className="ml-auto">推荐中...</span>}
                  </div>

                  {!searchSuggestLoading && searchSuggestions.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-default-400">
                      暂无相关推荐，按 Enter 搜索全部资料
                    </div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto py-1">
                      {searchSuggestions.map((file) => (
                        <button
                          key={file.id}
                          className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-default-50 dark:hover:bg-default-100/10"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            clearSearchSuggestions();
                            setSearchFocused(false);
                            navigate(`/file/${file.id}`);
                          }}
                          type="button"
                        >
                          <FileIcon
                            className="shrink-0"
                            fileName={file.name}
                            fileType={file.file_type}
                            size={30}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[13px] font-medium text-foreground">
                              {getDisplayFileName(file.name, file.file_type)}
                            </p>
                            <p className="mt-0.5 truncate text-[11px] text-default-500">
                              {file.category || "未分类"} · {formatFileSize(file.file_size)}
                            </p>
                          </div>
                          <span className="hidden shrink-0 text-[10px] text-default-400 sm:inline">
                            {file.download_count} 下载
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </TextField>
          <Button
            className="shrink-0"
            size="md"
            variant="primary"
            onPress={handleSearch}
          >
            搜索
          </Button>
        </div>

        {/* 分类（手机横向滚动 / 桌面侧边栏） */}
        <div className="flex gap-6">
          {/* 桌面侧边栏 - sticky */}
          <aside className="hidden w-48 shrink-0 md:block">
            <div className="sticky top-20 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3 shadow-[var(--shadow-sm)]">
              <p className="mb-2 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-default-400">
                科目分类
              </p>
              <nav className="flex flex-col gap-0.5">
                <SidebarItem
                  active={selectedCategory === null}
                  icon={getCategoryIcon("全部")}
                  label="全部"
                  onClick={() => setSelectedCategory(null)}
                />
                <SidebarItem
                  active={selectedCategory === RECOMMENDATION_CATEGORY_ID}
                  icon={getCategoryIcon("智能推荐")}
                  label="智能推荐"
                  onClick={() => setSelectedCategory(RECOMMENDATION_CATEGORY_ID)}
                />
                {categories.map((cat) => (
                  <SidebarItem
                    key={cat.id}
                    active={selectedCategory === cat.id}
                    icon={getCategoryIcon(cat.name)}
                    label={cat.name}
                    onClick={() => setSelectedCategory(cat.id)}
                  />
                ))}
              </nav>
            </div>
          </aside>

          {/* 手机横向滚动 chips */}
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="sticky top-16 z-10 -mx-4 bg-[var(--bg)]/80 px-4 py-2 backdrop-blur-md md:hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                <CategoryChip
                  active={selectedCategory === null}
                  label="全部"
                  onClick={() => setSelectedCategory(null)}
                />
                <CategoryChip
                  active={selectedCategory === RECOMMENDATION_CATEGORY_ID}
                  label="智能推荐"
                  onClick={() => setSelectedCategory(RECOMMENDATION_CATEGORY_ID)}
                />
                {categories.map((cat) => (
                  <CategoryChip
                    key={cat.id}
                    active={selectedCategory === cat.id}
                    label={cat.name}
                    onClick={() => setSelectedCategory(cat.id)}
                  />
                ))}
              </div>
            </div>

            {/* 主体 */}
            <div>
              {loading ? (
                <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="surface rounded-xl p-4">
                      <div className="flex gap-3">
                        <Skeleton className="h-11 w-11 rounded-lg" />
                        <div className="flex-1 space-y-2">
                          <Skeleton className="h-4 w-3/4 rounded" />
                          <Skeleton className="h-3 w-1/3 rounded" />
                        </div>
                      </div>
                      <Skeleton className="mt-3 h-3 w-full rounded" />
                      <Skeleton className="mt-2 h-3 w-4/5 rounded" />
                    </div>
                  ))}
                </div>
              ) : files.length === 0 ? (
                <Card className="surface">
                  <EmptyState
                    description="试试切换分类或更换搜索关键词"
                    title="暂无资料"
                  />
                </Card>
              ) : (
                <AnimatePresence mode="popLayout">
                  <motion.div
                    layout
                    className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-3"
                  >
                    {files.map((file, idx) => (
                      <motion.div
                        key={file.id}
                        layout
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        initial={{ opacity: 0, y: 12 }}
                        transition={{
                          duration: 0.3,
                          delay: Math.min(idx * 0.03, 0.3),
                        }}
                      >
                        <FileCard
                          file={file}
                          isLiked={likedIds.has(file.id)}
                          onClick={() => navigate(`/file/${file.id}`)}
                        />
                      </motion.div>
                    ))}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          </div>
        </div>
      </div>
    </DefaultLayout>
  );
}

function CategoryChip({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className={`no-tap-highlight flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] transition-colors ${
        active
          ? "border-foreground/30 bg-foreground text-background"
          : "border-[var(--border)] bg-[var(--card)] text-default-600 hover:bg-default-50 dark:hover:bg-default-100/20"
      }`}
      onClick={onClick}
      type="button"
    >
      <span>{label}</span>
    </button>
  );
}

function SidebarItem({
  label,
  active,
  icon,
  onClick,
}: {
  label: string;
  active: boolean;
  icon?: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      className={`w-full rounded-xl px-3 py-2 text-left text-[13px] transition-all ${
        active
          ? "bg-primary/10 font-semibold text-primary shadow-xs"
          : "text-default-600 hover:bg-default-100/70 hover:text-foreground dark:hover:bg-default-100/20"
      }`}
      onClick={onClick}
      type="button"
    >
      <span className="inline-flex items-center gap-2">
        {icon}
        {label}
      </span>
    </button>
  );
}

/** Map category name → Lucide icon */
function getCategoryIcon(name: string) {
  const cls = "h-3.5 w-3.5 shrink-0 opacity-60";
  const sw = 1.8;

  if (name === "全部") return <LayoutGrid className={cls} strokeWidth={sw} />;
  if (name.includes("智能推荐"))
    return <Sparkles className={cls} strokeWidth={sw} />;
  if (name.includes("英语")) return <Globe className={cls} strokeWidth={sw} />;
  if (name.includes("线性代数")) return <Plus className={cls} strokeWidth={sw} />;
  if (name.includes("概率") || name.includes("数理统计"))
    return <Binary className={cls} strokeWidth={sw} />;
  if (name.includes("物理")) return <Atom className={cls} strokeWidth={sw} />;
  if (name.includes("Java") || name.includes("java"))
    return <Coffee className={cls} strokeWidth={sw} />;
  if (name.includes("数据结构") || name.includes("算法"))
    return <Binary className={cls} strokeWidth={sw} />;
  if (name.includes("组成原理")) return <Cpu className={cls} strokeWidth={sw} />;
  if (name.includes("导论") || name.includes("计算机科学"))
    return <Monitor className={cls} strokeWidth={sw} />;
  if (name.includes("马克思") || name.includes("马原"))
    return <BookOpen className={cls} strokeWidth={sw} />;
  if (name.includes("习近平") || name.includes("习概"))
    return <BookMarked className={cls} strokeWidth={sw} />;

  return <FolderOpen className={cls} strokeWidth={sw} />;
}

function FileCard({
  file,
  isLiked,
  onClick,
}: {
  file: FileItem;
  isLiked?: boolean;
  onClick: () => void;
}) {
  const displayExt = (file.name.split(".").pop() || "").toUpperCase();
  const isDocOrPdf = ["PDF", "DOC", "DOCX"].includes(displayExt);

  return (
    <button
      className="surface spotlight group relative block w-full cursor-pointer overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] p-3.5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[var(--shadow-md)] sm:p-4"
      onClick={onClick}
      type="button"
    >
      <div className="mb-3 flex items-start gap-3">
        <FileIcon
          className="flex-shrink-0 transition-transform duration-300 group-hover:scale-105"
          fileName={file.name}
          fileType={file.file_type}
          size={38}
        />
        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 break-all text-[13px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary sm:text-[14px]">
            {getDisplayFileName(file.name, file.file_type)}
          </h3>
          <div className="mt-1.5 flex items-center gap-1.5">
            {file.category && (
              <span className="truncate rounded-md bg-default-100 px-1.5 py-0.5 text-[10px] font-medium text-default-600 dark:bg-default-100/20">
                {file.category}
              </span>
            )}
            {isDocOrPdf && (
              <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                {displayExt}
              </span>
            )}
          </div>
        </div>
      </div>

      <p className="mb-3.5 line-clamp-2 min-h-[2.25rem] text-[12px] leading-relaxed text-default-500">
        {file.description || "点击查看资料详情与首页预览"}
      </p>

      <div className="mb-3 flex items-center gap-1.5">
        <Avatar className="h-5 w-5" size="sm">
          <Avatar.Image
            alt={file.uploader_name}
            src={avatarUrl(file.uploader_name, file.uploader_avatar)}
          />
          <Avatar.Fallback>{file.uploader_name.slice(0, 1)}</Avatar.Fallback>
        </Avatar>
        <span className="truncate text-[11px] font-medium text-default-600">
          {file.uploader_name}
        </span>
        <span className="ml-auto whitespace-nowrap rounded bg-default-100/70 px-1.5 py-0.5 text-[10px] tabular-nums text-default-500 dark:bg-default-100/15">
          {formatFileSize(file.file_size)}
        </span>
      </div>

      <div className="flex items-center justify-between border-t border-[var(--border)] pt-2.5 text-[11px] text-default-500">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <Download className="h-3 w-3" strokeWidth={2} />
            <span className="tabular-nums">{file.download_count}</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <Heart
              className={`h-3 w-3 ${isLiked ? "fill-rose-500 text-rose-500" : ""}`}
              strokeWidth={2}
            />
            <span className="tabular-nums">{file.like_count}</span>
          </span>
          <span className="hidden items-center gap-1 sm:inline-flex">
            <MessageCircle className="h-3 w-3" strokeWidth={2} />
            <span className="tabular-nums">{file.comment_count}</span>
          </span>
        </div>
        <span className="text-[10px] text-default-400">{formatDate(file.created_at)}</span>
      </div>
    </button>
  );
}
