import { toast as heroToast } from "@heroui/react/toast";

export const toast = heroToast;

/** 从 axios 错误中提取后端 detail */
export function extractError(err: any, fallback = "操作失败"): string {
  return (
    err?.response?.data?.detail ||
    err?.response?.data?.message ||
    err?.message ||
    fallback
  );
}

export function toastError(err: unknown, fallback = "操作失败") {
  heroToast.danger(extractError(err, fallback));
}

export function toastSuccess(message: string, description?: string) {
  heroToast.success(message, description ? { description } : undefined);
}
