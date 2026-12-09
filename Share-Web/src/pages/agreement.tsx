import { useSearchParams, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { ArrowLeft } from "lucide-react";
import { motion } from "motion/react";

import DefaultLayout from "@/layouts/default";

type AgreementType = "user" | "privacy";

const USER_AGREEMENT = `
一、服务条款
欢迎使用 PaperShare（以下简称"本平台"）。在使用本平台服务前，请您仔细阅读以下条款。使用本平台即表示您同意遵守以下条款。

二、用户注册
1. 用户需提供真实、准确的注册信息。
2. 用户应妥善保管账号密码，因账号密码泄露造成的损失由用户自行承担。
3. 禁止使用他人信息注册账号。

三、用户行为规范
1. 用户上传的资料必须合法合规，不得包含违法、侵权、色情、暴力等内容。
2. 用户不得上传侵犯他人知识产权的内容。
3. 用户不得利用本平台从事任何违法活动。
4. 用户不得恶意刷积分、恶意举报等扰乱平台秩序的行为。

四、内容管理
1. 本平台有权对用户上传的内容进行审核。
2. 对于违规内容，本平台有权删除并对上传者进行处罚。
3. 用户上传的资料版权归原作者所有，本平台仅提供存储和分享服务。

五、免责声明
1. 本平台仅提供资料分享服务，不对资料内容的准确性、完整性、合法性负责。
2. 用户下载和使用资料产生的任何后果由用户自行承担。
3. 因不可抗力导致的服务中断，本平台不承担责任。
4. 本平台不对用户之间的纠纷承担任何责任。

六、积分规则
1. 积分仅用于平台内资料下载，不可兑换现金。
2. 本平台有权调整积分规则，调整后即时生效。
3. 禁止任何形式的积分交易行为。

七、协议修改
本平台有权随时修改本协议，修改后的协议将在平台公布。继续使用本平台即视为同意修改后的协议。
`.trim();

const PRIVACY_POLICY = `
一、信息收集
我们收集以下信息以提供服务：
1. 注册信息：用户名、邮箱地址。
2. 使用信息：上传记录、下载记录、积分变动记录。
3. 设备信息：设备型号、操作系统版本（用于优化服务）。

二、信息使用
我们使用收集的信息用于：
1. 提供、维护和改进我们的服务。
2. 发送服务通知和验证码。
3. 防止欺诈和滥用行为。
4. 遵守法律法规要求。

三、信息保护
1. 我们采用加密技术保护用户密码。
2. 我们不会向第三方出售用户个人信息。
3. 除法律要求外，我们不会向第三方披露用户信息。

四、信息存储
1. 用户信息存储在安全的服务器上。
2. 用户注销账号后，我们将在合理时间内删除相关信息。

五、用户权利
1. 用户有权查看和修改个人信息。
2. 用户有权注销账号。
3. 用户有权拒绝接收营销信息。

六、Cookie 使用
我们使用 Cookie 和类似技术来保持登录状态和改善用户体验。

七、未成年人保护
我们不会故意收集未满 14 周岁未成年人的个人信息。如发现误收集，我们将及时删除。

八、政策更新
我们可能会更新本隐私政策，更新后将在平台公布。继续使用本平台即视为同意更新后的政策。

九、联系我们
如有任何问题，请通过平台反馈功能联系我们。
`.trim();

export default function AgreementPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const type = (searchParams.get("type") as AgreementType) || "user";

  const setType = (t: AgreementType) => {
    setSearchParams((p) => {
      const next = new URLSearchParams(p);

      next.set("type", t);

      return next;
    });
  };

  const text = type === "user" ? USER_AGREEMENT : PRIVACY_POLICY;
  const title = type === "user" ? "用户协议" : "隐私政策";

  return (
    <DefaultLayout>
      <div className="mx-auto max-w-3xl">
        <button
          className="mb-4 inline-flex items-center gap-1.5 text-xs text-default-500 transition-colors hover:text-foreground"
          type="button"
          onClick={() => navigate(-1)}
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={2} />
          返回
        </button>

        <motion.div
          animate={{ opacity: 1, y: 0 }}
          className="space-y-5"
          initial={{ opacity: 0, y: 10 }}
          transition={{ duration: 0.3 }}
        >
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              {title}
            </h1>
            <p className="mt-1 text-xs text-default-500">更新日期：2026 年 1 月</p>
          </div>

          {/* Tabs */}
          <div
            className="grid w-full max-w-xs grid-cols-2 rounded-xl border border-[var(--border)] bg-default-50/60 p-1 dark:bg-default-100/20"
            role="tablist"
          >
            {(["user", "privacy"] as AgreementType[]).map((t) => (
              <button
                key={t}
                aria-selected={type === t}
                className={clsx(
                  "rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
                  type === t
                    ? "bg-[var(--card)] text-foreground shadow-[var(--shadow-sm)] ring-1 ring-[var(--border)]"
                    : "text-default-500 hover:text-foreground",
                )}
                role="tab"
                type="button"
                onClick={() => setType(t)}
              >
                {t === "user" ? "用户协议" : "隐私政策"}
              </button>
            ))}
          </div>

          <div className="surface rounded-2xl p-5 sm:p-7">
            <article className="prose prose-sm max-w-none whitespace-pre-wrap text-[14px] leading-7 text-default-700 dark:text-default-300">
              {text}
            </article>
          </div>
        </motion.div>
      </div>
    </DefaultLayout>
  );
}
