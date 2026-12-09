import { toast as heroToast } from "@heroui/react/toast";

export const toast = heroToast;

/** 从 axios 错误中安全提取字符串描述，防止对象/数组导致 React 崩溃 */
export function extractError(err: any, fallback = "操作失败"): string {
  const raw =
    err?.response?.data?.detail ??
    err?.response?.data?.message ??
    err?.message;
  if (typeof raw === "string" && raw.trim()) return raw;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw
      .map((item) => (typeof item === "string" ? item : item?.msg || JSON.stringify(item)))
      .join("；");
  }
  if (raw && typeof raw === "object") {
    return (raw as any).msg || (raw as any).message || JSON.stringify(raw);
  }
  return fallback;
}

export function toastError(err: unknown, fallback = "操作失败") {
  heroToast.danger(extractError(err, fallback));
}

export function toastSuccess(message: string, description?: string) {
  heroToast.success(message, description ? { description } : undefined);
}
