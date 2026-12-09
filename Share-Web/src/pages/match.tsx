import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@heroui/react/card";
import { Button } from "@heroui/react/button";
import { Avatar } from "@heroui/react/avatar";
import { Modal } from "@heroui/react/modal";
import { Input } from "@heroui/react/input";
import { TextArea } from "@heroui/react/textarea";
import { TextField } from "@heroui/react/textfield";
import { Label } from "@heroui/react/label";
import { Skeleton } from "@heroui/react/skeleton";
import { useOverlayState } from "@heroui/react";
import { motion } from "motion/react";
import {
  Users,
  Plus,
  Eye,
  Send,
  Sparkles,
  TrendingUp,
  Megaphone,
  Layers,
  QrCode,
} from "lucide-react";

import DefaultLayout from "@/layouts/default";
import api from "@/utils/api";
import { useAuth } from "@/contexts/AuthContext";
import { EmptyState } from "@/components/page-loader";
import { toastError, toastSuccess } from "@/utils/toast";
import { formatDate, avatarUrl } from "@/utils/format";

interface TeamRecruit {
  id: number;
  user_id: number;
  username: string;
  avatar: string;
  title: string;
  description: string;
  team_advantage: string;
  qr_code_url: string;
  status: string;
  recruit_status: string;
  view_count: number;
  created_at: string;
  is_expired: boolean;
  can_view: boolean;
  is_mine: boolean;
}

interface Stats {
  today_published: number;
  today_viewed: number;
  max_publish_per_day: number;
  max_view_per_day: number;
  can_publish: boolean;
  can_view: boolean;
}

export default function MatchPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [recruits, setRecruits] = useState<TeamRecruit[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [selected, setSelected] = useState<TeamRecruit | null>(null);
  const [form, setForm] = useState({
    title: "",
    description: "",
    team_advantage: "",
    qr_code_url: "",
    expire_days: 7,
  });

  const publishModal = useOverlayState();
  const detailModal = useOverlayState();

  useEffect(() => {
    fetchStats();
    fetchRecruits();
  }, []);

  const fetchStats = async () => {
    try {
      const { data } = await api.get("/team-recruits/stats");
      setStats(data);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchRecruits = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/team-recruits/", { params: { limit: 50 } });
      setRecruits(data.items || []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handlePublish = async () => {
    if (!form.title || !form.description) {
      toastError({ message: "请填写标题和描述" });
      return;
    }
    setPublishing(true);
    try {
      await api.post("/team-recruits/", form);
      toastSuccess("发布成功", "等待管理员审核");
      publishModal.close();
      setForm({
        title: "",
        description: "",
        team_advantage: "",
        qr_code_url: "",
        expire_days: 7,
      });
      fetchStats();
      fetchRecruits();
    } catch (err) {
      toastError(err, "发布失败");
    } finally {
      setPublishing(false);
    }
  };

  const handleViewDetail = async (r: TeamRecruit) => {
    if (!user) return navigate("/login");
    try {
      const { data } = await api.get(`/team-recruits/${r.id}`);
      setSelected(data);
      detailModal.open();
    } catch (err) {
      toastError(err, "查看失败");
    }
  };

  const searchingCount = recruits.filter(
    (r) => r.recruit_status === "searching",
  ).length;

  return (
    <DefaultLayout>
      <div className="space-y-8">
        <motion.section
          animate={{ opacity: 1, y: 0 }}
          initial={{ opacity: 0, y: 12 }}
          transition={{ duration: 0.4 }}
        >
          <div className="flex items-end justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-default-50/60 px-2.5 py-1 text-[11px] font-medium text-default-600 dark:bg-default-100/30">
                <Users className="h-3 w-3" strokeWidth={2.5} />
                <span>组队匹配</span>
              </div>
              <h1 className="mt-3 text-2xl font-semibold tracking-tight">
                寻找你的队友
              </h1>
              <p className="mt-1 text-sm text-default-500">
                发布招募信息，找到志同道合的伙伴
              </p>
            </div>
            {user && (
              <Button
                isDisabled={!stats?.can_publish}
                variant="primary"
                onPress={publishModal.open}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                  发布招募
                </span>
              </Button>
            )}
          </div>
        </motion.section>

        {stats && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard
              icon={<Send className="h-4 w-4" strokeWidth={2} />}
              label="今日发布"
              value={`${stats.today_published}/${stats.max_publish_per_day}`}
            />
            <StatCard
              icon={<Eye className="h-4 w-4" strokeWidth={2} />}
              label="今日查看"
              value={`${stats.today_viewed}/${stats.max_view_per_day}`}
            />
            <StatCard
              icon={<Sparkles className="h-4 w-4" strokeWidth={2} />}
              label="招募中"
              value={String(searchingCount)}
            />
            <StatCard
              icon={<TrendingUp className="h-4 w-4" strokeWidth={2} />}
              label="总招募"
              value={String(recruits.length)}
            />
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-44 w-full rounded-xl" />
            ))}
          </div>
        ) : recruits.length === 0 ? (
          <Card className="surface">
            <EmptyState
              action={
                user && (
                  <Button size="sm" variant="primary" onPress={publishModal.open}>
                    发布第一条招募
                  </Button>
                )
              }
              description="第一个发布招募的人将获得更多曝光"
              icon={<Megaphone className="h-5 w-5" strokeWidth={1.8} />}
              title="还没有招募信息"
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {recruits.map((r, i) => (
              <motion.button
                key={r.id}
                animate={{ opacity: 1, y: 0 }}
                className="surface spotlight group cursor-pointer overflow-hidden rounded-xl p-5 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[var(--shadow-md)]"
                initial={{ opacity: 0, y: 12 }}
                onClick={() => handleViewDetail(r)}
                transition={{
                  duration: 0.25,
                  delay: Math.min(i * 0.03, 0.3),
                }}
                type="button"
              >
                <div className="mb-3 flex items-start gap-3">
                  <Avatar size="md">
                    <Avatar.Image
                      alt={r.username}
                      src={avatarUrl(r.username, r.avatar)}
                    />
                    <Avatar.Fallback>{r.username.slice(0, 1)}</Avatar.Fallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                      {r.title}
                    </h3>
                    <p className="text-[11px] text-default-500">{r.username}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                      r.recruit_status === "searching"
                        ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-default-100 text-default-600"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        r.recruit_status === "searching"
                          ? "bg-emerald-500"
                          : "bg-default-400"
                      }`}
                    />
                    {r.recruit_status === "searching" ? "招募中" : "已完成"}
                  </span>
                </div>

                <p className="mb-3 line-clamp-3 min-h-[3.6rem] text-[13px] text-default-600">
                  {r.description}
                </p>

                {r.team_advantage && (
                  <div className="mb-3 flex items-start gap-2 rounded-lg bg-default-50/80 p-2 text-[11px] text-default-700 dark:bg-default-100/20">
                    <Sparkles
                      className="mt-0.5 h-3 w-3 flex-shrink-0 text-default-500"
                      strokeWidth={2}
                    />
                    <span className="line-clamp-2">{r.team_advantage}</span>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-[var(--border)] pt-3 text-[11px] text-default-500">
                  <span className="inline-flex items-center gap-1">
                    <Eye className="h-3 w-3" strokeWidth={2} />
                    <span className="tabular-nums">{r.view_count}</span>
                  </span>
                  <span>{formatDate(r.created_at)}</span>
                </div>
              </motion.button>
            ))}
          </div>
        )}

        {/* 发布弹窗 */}
        <Modal isOpen={publishModal.isOpen} onOpenChange={publishModal.setOpen}>
          <Modal.Backdrop>
            <Modal.Container placement="center" scroll="inside" size="md">
              <Modal.Dialog aria-label="发布招募">
              <Modal.Header>
                <Modal.Heading className="text-lg font-semibold">
                  发布招募
                </Modal.Heading>
              </Modal.Header>
              <Modal.Body className="space-y-4">
                <TextField fullWidth>
                  <Label className="mb-1.5 block text-xs font-medium">
                    招募标题 *
                  </Label>
                  <Input
                    placeholder="例如：寻找前端开发队友"
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </TextField>

                <TextField fullWidth>
                  <Label className="mb-1.5 block text-xs font-medium">
                    详细描述 *
                  </Label>
                  <TextArea
                    placeholder="描述项目内容、所需技能、预期目标"
                    rows={3}
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                  />
                </TextField>

                <TextField fullWidth>
                  <Label className="mb-1.5 block text-xs font-medium">
                    团队优势
                  </Label>
                  <Input
                    placeholder="介绍团队的亮点"
                    value={form.team_advantage}
                    onChange={(e) =>
                      setForm({ ...form, team_advantage: e.target.value })
                    }
                  />
                </TextField>

                <TextField fullWidth>
                  <Label className="mb-1.5 block text-xs font-medium">
                    联系二维码 URL
                  </Label>
                  <Input
                    placeholder="微信群或 QQ 群二维码链接"
                    type="url"
                    value={form.qr_code_url}
                    onChange={(e) =>
                      setForm({ ...form, qr_code_url: e.target.value })
                    }
                  />
                </TextField>

                <div>
                  <Label className="mb-1.5 block text-xs font-medium">
                    有效期
                  </Label>
                  <select
                    className="w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-sm text-foreground focus:border-foreground/30 focus:outline-none focus:ring-2 focus:ring-foreground/10"
                    value={form.expire_days}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        expire_days: parseInt(e.target.value),
                      })
                    }
                  >
                    <option value={7}>7 天</option>
                    <option value={14}>14 天</option>
                    <option value={30}>30 天</option>
                  </select>
                </div>
              </Modal.Body>
              <Modal.Footer className="flex justify-end gap-2">
                <Button variant="outline" onPress={() => publishModal.close()}>
                  取消
                </Button>
                <Button
                  isDisabled={publishing}
                  variant="primary"
                  onPress={handlePublish}
                >
                  {publishing ? "发布中..." : "发布"}
                </Button>
              </Modal.Footer>
              </Modal.Dialog>
            </Modal.Container>
          </Modal.Backdrop>
        </Modal>

        {/* 详情弹窗 */}
        <Modal isOpen={detailModal.isOpen} onOpenChange={detailModal.setOpen}>
          <Modal.Backdrop>
            <Modal.Container placement="center" scroll="inside" size="md">
              <Modal.Dialog aria-label="招募详情">
              {selected && (
                <>
                  <Modal.Header>
                    <div className="flex items-center gap-3">
                      <Avatar size="md">
                        <Avatar.Image
                          alt={selected.username}
                          src={avatarUrl(selected.username, selected.avatar)}
                        />
                        <Avatar.Fallback>
                          {selected.username.slice(0, 1)}
                        </Avatar.Fallback>
                      </Avatar>
                      <div className="min-w-0">
                        <Modal.Heading className="truncate text-base font-semibold">
                          {selected.title}
                        </Modal.Heading>
                        <p className="text-xs text-default-500">
                          {selected.username}
                        </p>
                      </div>
                    </div>
                  </Modal.Header>
                  <Modal.Body className="space-y-5">
                    <Section
                      icon={<Layers className="h-3 w-3" strokeWidth={2.5} />}
                      title="项目描述"
                    >
                      <p className="whitespace-pre-wrap text-sm leading-relaxed text-default-700">
                        {selected.description}
                      </p>
                    </Section>

                    {selected.team_advantage && (
                      <Section
                        icon={
                          <Sparkles className="h-3 w-3" strokeWidth={2.5} />
                        }
                        title="团队优势"
                      >
                        <div className="rounded-lg border border-[var(--border)] bg-default-50/50 p-3 dark:bg-default-100/20">
                          <p className="text-sm text-default-700">
                            {selected.team_advantage}
                          </p>
                        </div>
                      </Section>
                    )}

                    {selected.qr_code_url && (
                      <Section
                        icon={<QrCode className="h-3 w-3" strokeWidth={2.5} />}
                        title="联系方式"
                      >
                        <img
                          alt="联系二维码"
                          className="mx-auto h-44 w-44 rounded-lg border border-[var(--border)]"
                          src={selected.qr_code_url}
                        />
                        <p className="mt-2 text-center text-[11px] text-default-500">
                          扫码加入团队
                        </p>
                      </Section>
                    )}

                    <hr className="border-[var(--border)]" />

                    <div className="flex justify-between text-[11px] text-default-500">
                      <span>发布时间：{formatDate(selected.created_at)}</span>
                      <span className="tabular-nums">
                        {selected.view_count} 次查看
                      </span>
                    </div>
                  </Modal.Body>
                  <Modal.Footer className="flex justify-end">
                    <Button
                      variant="outline"
                      onPress={() => detailModal.close()}
                    >
                      关闭
                    </Button>
                  </Modal.Footer>
                </>
              )}
              </Modal.Dialog>
            </Modal.Container>
          </Modal.Backdrop>
        </Modal>
      </div>
    </DefaultLayout>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="surface relative overflow-hidden rounded-xl p-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-default-500">
            {label}
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
            {value}
          </p>
        </div>
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-default-100 text-default-500 dark:bg-default-100/40">
          {icon}
        </span>
      </div>
    </div>
  );
}

function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div>
      <h4 className="mb-2 inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-default-500">
        {icon}
        {title}
      </h4>
      {children}
    </div>
  );
}
