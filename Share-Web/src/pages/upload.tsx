import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@heroui/react/button";
import { TextField } from "@heroui/react/textfield";
import { Input } from "@heroui/react/input";
import { TextArea } from "@heroui/react/textarea";
import { Label } from "@heroui/react/label";
import { Select } from "@heroui/react/select";
import { ListBox } from "@heroui/react/list-box";
import { motion } from "motion/react";
import {
  ChevronDown,
  Plus,
  Upload,
  Check,
  X,
} from "lucide-react";

import DefaultLayout from "@/layouts/default";
import api from "@/utils/api";
import { toastError, toastSuccess } from "@/utils/toast";
import { formatFileSize } from "@/utils/format";
import { FileIcon } from "@/components/file-icon";

interface Category {
  id: number;
  name: string;
  icon: string;
}

interface UploadQuota {
  used: number;
  limit: number;
  remaining: number;
  can_upload: boolean;
  message?: string | null;
}

const FIELD_BORDER =
  "rounded-lg border border-[var(--border)] bg-[var(--card)] hover:border-foreground/25 focus-within:border-foreground/40 focus-within:ring-2 focus-within:ring-foreground/10 transition-colors";

export default function UploadPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState<Category[]>([]);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    category_id: "",
    file: null as File | null,
  });
  const [creatingCategory, setCreatingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [quota, setQuota] = useState<UploadQuota | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const newCategoryInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetchCategories();
    fetchUploadQuota();
  }, []);

  useEffect(() => {
    if (creatingCategory) {
      // Focus the input shortly after it mounts to avoid the autoFocus a11y rule
      const t = window.setTimeout(() => newCategoryInputRef.current?.focus(), 0);

      return () => window.clearTimeout(t);
    }
  }, [creatingCategory]);

  const fetchCategories = async () => {
    try {
      const { data } = await api.get("/categories/");

      setCategories(data);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(e);
    }
  };

  const fetchUploadQuota = async (): Promise<UploadQuota | null> => {
    try {
      const { data } = await api.get("/files/upload-quota");
      setQuota(data);
      return data;
    } catch {
      return null;
    }
  };

  const handleCreateCategory = async () => {
    const name = newCategoryName.trim();

    if (!name) {
      toastError({ message: "请输入分类名称" });

      return;
    }
    setSavingCategory(true);
    try {
      const { data } = await api.post("/categories/", { name });

      setCategories((prev) => {
        if (prev.some((c) => c.id === data.id)) return prev;

        return [...prev, data].sort(
          (a, b) =>
            (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.id - b.id,
        );
      });
      setForm((p) => ({ ...p, category_id: String(data.id) }));
      setNewCategoryName("");
      setCreatingCategory(false);
      toastSuccess("分类已添加");
    } catch (err) {
      toastError(err, "新建分类失败");
    } finally {
      setSavingCategory(false);
    }
  };

  const ALLOWED_UPLOAD_EXTS = [".pdf", ".doc", ".docx"];
  const isAndroid =
    typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const inferExtFromFile = (f: File): string => {
    if (f.name.includes(".")) {
      const ext = f.name.slice(f.name.lastIndexOf(".")).toLowerCase();
      if (ALLOWED_UPLOAD_EXTS.includes(ext)) return ext;
    }
    const mime = (f.type || "").toLowerCase();
    if (mime === "application/pdf") return ".pdf";
    if (mime === "application/msword") return ".doc";
    if (mime.includes("wordprocessingml")) return ".docx";
    return f.name.includes(".")
      ? f.name.slice(f.name.lastIndexOf(".")).toLowerCase()
      : "";
  };

  const applySelectedFile = (f: File) => {
    if (quota && !quota.can_upload) {
      toastError({ message: quota.message || "每天最多只能上传5个文件，请明天再试" });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    const ext = inferExtFromFile(f);
    if (!ALLOWED_UPLOAD_EXTS.includes(ext)) {
      toastError({ message: "仅支持上传 PDF 和 Word（.pdf、.doc、.docx）文件" });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setForm((p) => ({
      ...p,
      file: f,
      name: p.name || f.name.replace(/\.[^/.]+$/, ""),
    }));
    setFileExt(ext);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.[0]) {
      applySelectedFile(e.target.files[0]);
    }
  };

  const [fileExt, setFileExt] = useState("");
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) {
      applySelectedFile(f);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const resetForm = () => {
    setForm({ name: "", description: "", category_id: "", file: null });
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleUpload = async () => {
    if (quota && !quota.can_upload) {
      toastError({ message: quota.message || "每天最多只能上传5个文件，请明天再试" });
      return;
    }
    if (!form.file) {
      toastError({ message: "请选择文件" });

      return;
    }
    if (!form.name.trim()) {
      toastError({ message: "请填写资料名称" });

      return;
    }
    const latestQuota = await fetchUploadQuota();
    if (latestQuota && !latestQuota.can_upload) {
      toastError({ message: latestQuota.message || "每天最多只能上传5个文件，请明天再试" });
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    try {
      const fd = new FormData();
      const inferredExt = inferExtFromFile(form.file);
      const uploadFilename = form.file.name.includes(".")
        ? form.file.name
        : `${form.name.trim() || "document"}${inferredExt}`;

      fd.append("file", form.file, uploadFilename);
      fd.append("name", form.name);
      fd.append("description", form.description);
      if (form.category_id) fd.append("category_id", form.category_id);
      fd.append("ai_summary", "1");
      await api.post("/files/upload", fd, {
        timeout: 120000,
        onUploadProgress: (evt) => {
          if (evt.total && evt.total > 0) {
            setUploadProgress(Math.min(99, Math.round((evt.loaded * 100) / evt.total)));
          }
        },
      });
      setUploadProgress(100);
      toastSuccess("上传成功", "等待管理员审核");
      resetForm();
      navigate("/");
    } catch (err) {
      toastError(err, "上传失败");
    } finally {
      setUploading(false);
      setUploadProgress(null);
    }
  };

  return (
    <DefaultLayout>
      <motion.div
        animate={{ opacity: 1, y: 0 }}
        className="mx-auto max-w-2xl"
        initial={{ opacity: 0, y: 12 }}
        transition={{ duration: 0.4 }}
      >
        {/* Page header */}
        <div className="mb-6 text-center">
          <h1 className="text-xl font-semibold text-foreground">上传资料</h1>
          <p className="mt-1 text-sm text-default-500">
            分享你的学习资料，帮助更多同学
            {quota && (
              <span className="ml-2 text-xs text-default-400">
                · 今日剩余 {quota.remaining} / {quota.limit} 次
              </span>
            )}
          </p>
        </div>

        {quota && !quota.can_upload && (
          <div className="mb-4 rounded-xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            {quota.message || "每天最多只能上传5个文件，请明天再试"}
          </div>
        )}

        {/* Card wrapper */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-6 shadow-sm sm:p-8 space-y-6">
        {/* 文件 */}
        <div>
          <p className="mb-2 text-sm font-medium text-foreground">
            选择文件 <span className="text-rose-500">*</span>
          </p>
          <label
            className={`flex cursor-pointer items-center gap-4 rounded-xl border-2 border-dashed px-5 py-5 transition-all ${
              isDragging
                ? "border-primary bg-primary/5 dark:bg-primary/10 scale-[1.01]"
                : form.file
                  ? "border-emerald-300 bg-emerald-50/50 dark:border-emerald-500/30 dark:bg-emerald-500/5"
                  : "border-default-200 bg-default-50/50 hover:border-default-300 hover:bg-default-50 dark:border-default-100/30 dark:bg-default-100/10 dark:hover:border-default-100/50"
            }`}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
          >
            {form.file ? (
              <FileIcon
                className="flex-shrink-0"
                fileName={form.file.name}
                size={40}
              />
            ) : (
              <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary dark:bg-primary/20">
                <Upload className="h-6 w-6" strokeWidth={1.8} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              {form.file ? (
                <>
                  <p className="truncate text-sm font-medium text-foreground">
                    {form.file.name}
                  </p>
                  <p className="text-[11px] tabular-nums text-default-500">
                    {formatFileSize(form.file.size)}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm text-foreground">
                    {isDragging ? "松开即可上传" : "点击选择或拖拽文件到此处"}
                  </p>
                  <p className="text-[11px] text-default-500">
                    仅支持 PDF、Word（.pdf、.doc、.docx）格式
                  </p>
                </>
              )}
            </div>
            {form.file && (
              <button
                aria-label="取消选择文件"
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-default-400 transition-colors hover:bg-default-100 hover:text-foreground dark:hover:bg-default-100/40"
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setForm((p) => ({ ...p, file: null, name: "" }));
                  setFileExt("");
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
            )}
            <input
              ref={fileInputRef}
              accept={
                isAndroid
                  ? undefined
                  : ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              }
              className="sr-only"
              type="file"
              onChange={handleFileSelect}
            />
          </label>
          {uploadProgress !== null && (
            <div className="mt-2.5 space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-default-200 dark:bg-default-100/20">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-right text-[11px] tabular-nums text-default-500">
                上传进度 {uploadProgress}%
              </p>
            </div>
          )}
        </div>

        {/* 名称 */}
        <TextField fullWidth>
          <Label className="mb-2 block text-sm font-medium text-foreground">
            资料名称 <span className="text-rose-500">*</span>
          </Label>
          <div className={`flex items-center ${FIELD_BORDER}`}>
            <Input
              className="flex-1 border-none bg-transparent px-3 py-2 text-sm focus:ring-0"
              placeholder="请输入资料名称"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
            {fileExt && (
              <span className="mr-3 flex-shrink-0 rounded bg-default-100 px-2 py-0.5 text-xs font-medium text-default-600 dark:bg-default-200/40">
                {fileExt}
              </span>
            )}
          </div>
        </TextField>

        {/* 描述 */}
        <TextField fullWidth>
          <Label className="mb-2 block text-sm font-medium text-foreground">
            资料描述
          </Label>
          <TextArea
            className={`min-h-[120px] resize-y px-3 py-2 text-sm leading-relaxed ${FIELD_BORDER}`}
            placeholder="简要介绍这份资料"
            rows={4}
            value={form.description}
            onChange={(e) =>
              setForm({ ...form, description: e.target.value })
            }
          />
        </TextField>

        {/* 分类 */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-medium text-foreground">分类</p>
            {!creatingCategory && (
              <button
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary transition-colors hover:opacity-80"
                type="button"
                onClick={() => setCreatingCategory(true)}
              >
                <Plus className="h-3 w-3" strokeWidth={2.5} />
                新建分类
              </button>
            )}
          </div>

          {creatingCategory ? (
            <div className={`flex items-center gap-1 ${FIELD_BORDER}`}>
              <input
                ref={newCategoryInputRef}
                className="flex-1 bg-transparent px-3 py-2 text-sm text-foreground placeholder:text-default-400 focus:outline-none"
                disabled={savingCategory}
                placeholder="输入新分类名称（如：高等数学）"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleCreateCategory();
                  } else if (e.key === "Escape") {
                    setCreatingCategory(false);
                    setNewCategoryName("");
                  }
                }}
              />
              <button
                aria-label="取消"
                className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md text-default-500 transition-colors hover:bg-default-100 hover:text-foreground dark:hover:bg-default-100/40"
                disabled={savingCategory}
                type="button"
                onClick={() => {
                  setCreatingCategory(false);
                  setNewCategoryName("");
                }}
              >
                <X className="h-4 w-4" strokeWidth={2} />
              </button>
              <button
                aria-label="确认新建"
                className="mr-1 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground transition-colors hover:opacity-90 disabled:opacity-50"
                disabled={savingCategory || !newCategoryName.trim()}
                type="button"
                onClick={handleCreateCategory}
              >
                <Check className="h-4 w-4" strokeWidth={2.5} />
              </button>
            </div>
          ) : (
            <Select
              fullWidth
              aria-label="分类"
              placeholder="请选择分类"
              selectedKey={form.category_id || null}
              onSelectionChange={(k) =>
                setForm({ ...form, category_id: k == null ? "" : String(k) })
              }
            >
              <Select.Trigger
                className={`flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-foreground data-[open=true]:border-foreground/40 ${FIELD_BORDER}`}
              >
                <Select.Value className="flex-1 truncate text-left data-[placeholder=true]:text-default-400" />
                <Select.Indicator>
                  <ChevronDown
                    className="h-4 w-4 text-default-500"
                    strokeWidth={2}
                  />
                </Select.Indicator>
              </Select.Trigger>
              <Select.Popover className="z-50 mt-1 w-[var(--trigger-width)] rounded-lg border border-[var(--border)] bg-[var(--card)] p-1 shadow-[var(--shadow-lg)]">
                <ListBox className="max-h-60 overflow-auto outline-none">
                  {categories.map((cat) => (
                    <ListBox.Item
                      key={cat.id}
                      className="flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-2 text-sm text-foreground outline-none data-[focused=true]:bg-default-100 data-[selected=true]:bg-default-200 data-[selected=true]:font-medium dark:data-[focused=true]:bg-default-100/40 dark:data-[selected=true]:bg-default-100/60"
                      id={String(cat.id)}
                      textValue={cat.name}
                    >
                      <span>{cat.name}</span>
                    </ListBox.Item>
                  ))}
                </ListBox>
              </Select.Popover>
            </Select>
          )}
        </div>

        <div className="flex justify-end gap-3 border-t border-[var(--border)] pt-5">
          <Button variant="outline" onPress={resetForm}>
            重置
          </Button>
          <Button
            isDisabled={uploading || (quota !== null && !quota.can_upload)}
            variant="primary"
            onPress={handleUpload}
          >
            <span className="inline-flex items-center gap-1.5">
              <Upload className="h-4 w-4" strokeWidth={2} />
              {uploading ? "上传中..." : "提交上传"}
            </span>
          </Button>
        </div>
        </div>
      </motion.div>
    </DefaultLayout>
  );
}
