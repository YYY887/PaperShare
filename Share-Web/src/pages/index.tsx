import { useState, useEffect, useMemo, useRef, useCallback } from "react";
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
  cover_url?: string;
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

function getFileCoverUrl(fileId: number) {
  const base = (api.defaults.baseURL || "/api").replace(/\/$/, "");
  return `${base}/files/${fileId}/cover`;
}

function FileCoverThumb({
  file,
  className,
  iconSize = 38,
}: {
  file: FileItem;
  className?: string;
  iconSize?: number;
}) {
  // 优先直连七牛云 CDN cover_url，缺失时再回退后端 /cover 生成
  const [stage, setStage] = useState<"direct" | "api" | "icon">(
    file.cover_url ? "direct" : "api",
  );

  useEffect(() => {
    setStage(file.cover_url ? "direct" : "api");
  }, [file.id, file.cover_url]);

  if (stage === "icon") {
    return (
      <div className={`flex items-center justify-center bg-default-50/70 dark:bg-default-100/10 ${className || ""}`}>
        <FileIcon
          className="shrink-0"
          fileName={file.name}
          fileType={file.file_type}
          size={iconSize}
        />
      </div>
    );
  }

  const src = stage === "direct" && file.cover_url ? file.cover_url : getFileCoverUrl(file.id);

  return (
    <img
      alt={getDisplayFileName(file.name, file.file_type)}
      className={`bg-white object-cover object-top dark:brightness-[0.94] ${className || ""}`}
      loading="lazy"
      src={src}
      onError={() => setStage((prev) => (prev === "direct" ? "api" : "icon"))}
    />
  );
}

const PAGE_SIZE = 10;

export default function IndexPage() {
  const navigate = useNavigate();
  const { user, refreshUser } = useAuth();
  const [categories, setCategories] = useState<Category[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeSearch, setActiveSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [signedToday, setSignedToday] = useState<boolean | null>(null);
  const [signing, setSigning] = useState(false);
  const [likedIds, setLikedIds] = useState<Set<number>>(new Set());
  const [searchSuggestions, setSearchSuggestions] = useState<FileItem[]>([]);
  const [searchSuggestLoading, setSearchSuggestLoading] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    fetchCategories();
    fetchAnnouncement();
  }, []);

  useEffect(() => {
    setActiveSearch("");
    setSearchQuery("");
    fetchFiles(true, "");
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

  const fetchFiles = useCallback(
    async (reset = true, searchOverride?: string) => {
      const keyword =
        searchOverride !== undefined ? searchOverride.trim() : activeSearch.trim();

      if (reset) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      try {
        if (selectedCategory === RECOMMENDATION_CATEGORY_ID) {
          const { data } = await api.get("/recommendations/files", {
            params: {
              ...(keyword ? { query: keyword } : {}),
              top_k: 20,
            },
          });

          setFiles(Array.isArray(data) ? data : []);
          setHasMore(false);

          return;
        }

        const skip = reset ? 0 : files.length;
        const params: Record<string, unknown> = {
          skip,
          limit: PAGE_SIZE,
        };

        if (selectedCategory && !keyword) {
          params.category_id = selectedCategory;
        }
        if (keyword) {
          params.search = keyword;
        }

        const { data } = await api.get("/files/", { params });
        const batch: FileItem[] = Array.isArray(data) ? data : [];

        if (reset) {
          setFiles(batch);
        } else {
          setFiles((prev) => {
            const seen = new Set(prev.map((item) => item.id));
            const next = batch.filter((item) => !seen.has(item.id));

            return [...prev, ...next];
          });
        }
        setHasMore(batch.length === PAGE_SIZE);
      } catch (e) {
        console.error(e);
      } finally {
        if (reset) {
          setLoading(false);
        } else {
          setLoadingMore(false);
        }
      }
    },
    [selectedCategory, activeSearch, files.length],
  );

  useEffect(() => {
    const el = loadMoreRef.current;

    if (!el || !hasMore || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchFiles(false);
        }
      },
      { rootMargin: "240px" },
    );

    observer.observe(el);

    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, fetchFiles]);

  const handleSearch = async () => {
    const keyword = searchQuery.trim();

    setActiveSearch(keyword);
    await fetchFiles(true, keyword);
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

  const stats = useMemo(
    () => ({
      total: files.length,
      downloads: files.reduce((s, f) => s + f.download_count, 0),
    }),
    [files],
  );

  return (
    <DefaultLayout>
      <div className="space-y-8">
        {/* Hero */}
        <motion.section
          animate={{ opacity: 1, y: 0 }}
          className="flex items-start justify-between gap-4"
          initial={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.4 }}
        >
          <div className="space-y-2">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-default-50/60 px-2.5 py-1 text-[11px] font-medium text-default-600 dark:bg-default-100/30">
              <Sparkles className="h-3 w-3" strokeWidth={2.5} />
              <span>资料共享平台</span>
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-foreground tracking-balanced md:text-4xl">
              分享知识，<span className="text-default-400">共同成长</span>
            </h1>
            <p className="max-w-xl text-sm text-default-500">
              上传与发现优质学习资料，加入社区共建。已有 {stats.total} 份资料，{" "}
              <span className="tabular-nums">{stats.downloads}</span> 次下载。
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              size="sm"
              variant="primary"
              onPress={() => navigate(user ? "/upload" : "/login")}
            >
              <Upload className="h-4 w-4" strokeWidth={2} />
              <span className="hidden sm:inline">上传资料</span>
            </Button>
            {user && (
              <Button
                aria-label={signedToday ? "今日已签到" : "每日签到"}
                className="relative"
                isDisabled={signedToday === true || signing}
                size="sm"
                variant={signedToday ? "outline" : "primary"}
                onPress={handleSignIn}
              >
                {signedToday ? (
                  <CalendarCheck className="h-4 w-4" strokeWidth={2} />
                ) : (
                  <CalendarPlus className="h-4 w-4" strokeWidth={2} />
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
                <Megaphone className="h-4 w-4" strokeWidth={2} />
                <span className="hidden sm:inline">
                  公告{announcements.length > 1 ? `(${announcements.length})` : ""}
                </span>
                <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-rose-500" />
              </Button>
            )}
          </div>
        </motion.section>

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
                    setActiveSearch("");
                    clearSearchSuggestions();
                    fetchFiles(true, "");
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
                          delay: Math.min((idx % PAGE_SIZE) * 0.03, 0.25),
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

              {/* 下滑自动加载触发器与状态提示 */}
              {!loading && files.length > 0 && (
                <div ref={loadMoreRef} className="mt-6 flex items-center justify-center py-4">
                  {loadingMore ? (
                    <div className="inline-flex items-center gap-2 text-xs text-default-500">
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-default-300 border-t-primary" />
                      <span>正在加载更多资料...</span>
                    </div>
                  ) : hasMore ? (
                    <span className="text-xs text-default-400">继续下滑加载更多</span>
                  ) : (
                    <span className="text-xs text-default-400">已展示全部 {files.length} 份资料</span>
                  )}
                </div>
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
      className="surface spotlight group relative flex w-full cursor-pointer flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-[var(--shadow-md)]"
      onClick={onClick}
      type="button"
    >
      {/* 资料首页预览封面（竖版大预览） */}
      <div className="relative aspect-[4/5] w-full overflow-hidden border-b border-[var(--border)] bg-default-50/70 dark:bg-default-100/10">
        <FileCoverThumb
          className="h-full w-full transition-transform duration-500 group-hover:scale-[1.03]"
          file={file}
          iconSize={52}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/15 to-transparent" />
        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          {isDocOrPdf && (
            <span className="rounded-md bg-background/90 px-1.5 py-0.5 text-[10px] font-semibold text-primary shadow-xs backdrop-blur-sm">
              {displayExt}
            </span>
          )}
          {file.category && (
            <span className="truncate rounded-md bg-background/90 px-1.5 py-0.5 text-[10px] font-medium text-default-700 shadow-xs backdrop-blur-sm">
              {file.category}
            </span>
          )}
        </div>
      </div>

      {/* 底部信息：标题 + 发布者与点赞/下载数据 */}
      <div className="flex flex-1 flex-col justify-between gap-2.5 p-3 sm:p-3.5">
        <h3 className="line-clamp-2 break-all text-[13px] font-semibold leading-snug text-foreground transition-colors group-hover:text-primary sm:text-[14px]">
          {getDisplayFileName(file.name, file.file_type)}
        </h3>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-2 text-[11px] text-default-500">
          <div className="flex min-w-0 items-center gap-1.5">
            <Avatar className="h-4 w-4 shrink-0" size="sm">
              <Avatar.Image
                alt={file.uploader_name}
                src={avatarUrl(file.uploader_name, file.uploader_avatar)}
              />
              <Avatar.Fallback>{file.uploader_name.slice(0, 1)}</Avatar.Fallback>
            </Avatar>
            <span className="truncate text-[11px] font-medium text-default-600">
              {file.uploader_name}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span className="inline-flex items-center gap-0.5">
              <Download className="h-3 w-3" strokeWidth={2} />
              <span className="tabular-nums">{file.download_count}</span>
            </span>
            <span className="inline-flex items-center gap-0.5">
              <Heart
                className={`h-3 w-3 ${isLiked ? "fill-rose-500 text-rose-500" : ""}`}
                strokeWidth={2}
              />
              <span className="tabular-nums">{file.like_count}</span>
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}
