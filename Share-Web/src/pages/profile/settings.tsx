import { useEffect, useRef, useState } from "react";
import { Button } from "@heroui/react/button";
import { Avatar } from "@heroui/react/avatar";

import api from "@/utils/api";
import { useAuth } from "@/contexts/AuthContext";
import { toastError, toastSuccess } from "@/utils/toast";
import { avatarUrl } from "@/utils/format";
import { EmptyState } from "@/components/page-loader";
import { Card } from "@heroui/react/card";
import DefaultLayout from "@/layouts/default";
import { ProfileSubPageLayout } from "./_layout";

const FIELD_CLS =
  "w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm text-foreground placeholder:text-default-400 focus:border-foreground/40 focus:outline-none focus:ring-2 focus:ring-foreground/10";

export default function ProfileSettingsPage() {
  const { user, refreshUser } = useAuth();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [username, setUsername] = useState("");
  const [avatar, setAvatar] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!user) return;
    setUsername(user.username);
    setAvatar(user.avatar || "");
  }, [user]);

  if (!user) {
    return (
      <DefaultLayout>
        <Card className="surface">
          <EmptyState title="请先登录" />
        </Card>
      </DefaultLayout>
    );
  }

  const handleAvatarFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];

    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toastError({ message: "请选择图片文件" });

      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toastError({ message: "图片不能超过 5MB" });

      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();

      fd.append("file", file);
      const { data } = await api.post("/users/avatar", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (data?.avatar) {
        setAvatar(data.avatar);
        await refreshUser();
        toastSuccess("头像已更新");
      }
    } catch (err) {
      toastError(err, "上传失败");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await api.put("/users/me", { username });
      await refreshUser();
      toastSuccess("资料已更新");
    } catch (err) {
      toastError(err, "更新失败");
    } finally {
      setLoading(false);
    }
  };

  const previewSrc = avatarUrl(username || user.username, avatar);

  return (
    <ProfileSubPageLayout description="修改账号资料" title="账号设置">
      <div className="space-y-5">
        {/* 头像 */}
        <div>
          <p className="mb-2 text-xs font-medium text-default-700">头像</p>
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16" size="lg">
              <Avatar.Image alt="头像" src={previewSrc} />
              <Avatar.Fallback>
                {(username || user.username || "?").slice(0, 1).toUpperCase()}
              </Avatar.Fallback>
            </Avatar>
            <div>
              <Button
                isDisabled={uploading}
                size="sm"
                variant="outline"
                onPress={() => fileRef.current?.click()}
              >
                {uploading ? "上传中..." : "更换头像"}
              </Button>
              <p className="mt-1.5 text-[11px] text-default-500">
                支持 JPG/PNG/WEBP，建议 ≤ 5MB
              </p>
              <input
                ref={fileRef}
                accept="image/*"
                className="hidden"
                type="file"
                onChange={handleAvatarFile}
              />
            </div>
          </div>
        </div>

        {/* 用户名 */}
        <div>
          <label
            className="mb-1.5 block text-xs font-medium text-default-700"
            htmlFor="settings-username"
          >
            用户名
          </label>
          <input
            className={FIELD_CLS}
            id="settings-username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </div>

        {/* 邮箱（只读） */}
        <div>
          <label
            className="mb-1.5 block text-xs font-medium text-default-700"
            htmlFor="settings-email"
          >
            邮箱
          </label>
          <input
            className="w-full cursor-not-allowed rounded-lg border border-[var(--border)] bg-default-100/50 px-3 py-2 text-sm text-default-500"
            disabled
            id="settings-email"
            type="email"
            value={user.email}
          />
          <p className="mt-1 text-[11px] text-default-500">邮箱不可修改</p>
        </div>

        <Button isDisabled={loading} variant="primary" onPress={handleSubmit}>
          {loading ? "保存中..." : "保存修改"}
        </Button>
      </div>
    </ProfileSubPageLayout>
  );
}
