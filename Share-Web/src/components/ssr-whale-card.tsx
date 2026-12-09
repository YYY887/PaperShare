import { useRef, useState } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";
import { RotateCw, Sparkles, X } from "lucide-react";

type CardFinish = "holo" | "gold" | "pearl";

interface SSRWhaleCardModalProps {
  imageSrc: string;
  onClose: () => void;
}

const FINISH_OPTIONS: { id: CardFinish; label: string }[] = [
  { id: "holo", label: "镭射彩虹" },
  { id: "gold", label: "黑金烫金" },
  { id: "pearl", label: "星辰珠光" },
];

const SPARKLES = [
  { top: "14%", left: "16%", delay: 0, size: 14 },
  { top: "22%", left: "82%", delay: 0.6, size: 18 },
  { top: "48%", left: "12%", delay: 1.2, size: 12 },
  { top: "58%", left: "86%", delay: 0.4, size: 16 },
  { top: "74%", left: "24%", delay: 1.5, size: 13 },
  { top: "34%", left: "76%", delay: 0.9, size: 11 },
];

export function SSRWhaleCardModal({
  imageSrc,
  onClose,
}: SSRWhaleCardModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [finish, setFinish] = useState<CardFinish>("holo");
  const [flipped, setFlipped] = useState(false);
  const [dragging, setDragging] = useState(false);

  const normX = useMotionValue(0);
  const normY = useMotionValue(0);
  const dragOffsetX = useRef(0);
  const dragOffsetY = useRef(0);

  const rotateX = useSpring(useTransform(normY, [-1, 1], [22, -22]), {
    stiffness: 200,
    damping: 22,
  });
  const rotateY = useSpring(useTransform(normX, [-1, 1], [-26, 26]), {
    stiffness: 200,
    damping: 22,
  });

  // Parallax shifts for 3D depth layers
  const imgX = useTransform(rotateY, [-26, 26], [-8, 8]);
  const imgY = useTransform(rotateX, [-22, 22], [8, -8]);

  // Foil angle / position driven directly by viewing angle
  const foilPosX = useTransform(normX, [-1, 1], ["0%", "100%"]);
  const foilPosY = useTransform(normY, [-1, 1], ["0%", "100%"]);
  const sheenBg = useTransform(
    [foilPosX, foilPosY],
    ([px, py]) =>
      `radial-gradient(280px circle at ${px} ${py}, rgba(255,255,255,0.45), transparent 65%)`
  );

  const updatePointer = (clientX: number, clientY: number) => {
    const rect = cardRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((clientX - rect.left) / rect.width) * 2 - 1;
    const y = ((clientY - rect.top) / rect.height) * 2 - 1;
    normX.set(Math.max(-1, Math.min(1, x)));
    normY.set(Math.max(-1, Math.min(1, y)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setDragging(true);
    dragOffsetX.current = e.clientX;
    dragOffsetY.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      const dx = (e.clientX - dragOffsetX.current) / 140;
      const dy = (e.clientY - dragOffsetY.current) / 160;
      normX.set(Math.max(-1, Math.min(1, dx)));
      normY.set(Math.max(-1, Math.min(1, dy)));
      return;
    }
    updatePointer(e.clientX, e.clientY);
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleMouseLeave = () => {
    if (!dragging) {
      normX.set(0);
      normY.set(0);
    }
  };

  const borderGradient =
    finish === "gold"
      ? "from-amber-200 via-yellow-500 to-amber-300"
      : finish === "pearl"
        ? "from-slate-100 via-sky-200 to-rose-100"
        : "from-cyan-300 via-fuchsia-400 to-amber-300";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/82 p-4 backdrop-blur-md select-none"
    >
      {/* Close Button */}
      <motion.button
        type="button"
        aria-label="关闭闪卡"
        whileHover={{ scale: 1.1, rotate: 90 }}
        whileTap={{ scale: 0.9 }}
        onClick={onClose}
        className="absolute top-4 right-4 z-20 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25 sm:top-6 sm:right-6"
      >
        <X className="h-5 w-5" />
      </motion.button>

      {/* 3D Perspective Stage */}
      <motion.div
        initial={{ scale: 0.88, opacity: 0, y: 24 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 16 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        onClick={(e) => e.stopPropagation()}
        style={{ perspective: 1400 }}
        className="relative flex flex-col items-center"
      >
        <motion.div
          ref={cardRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onMouseLeave={handleMouseLeave}
          style={{
            rotateX,
            rotateY,
            transformStyle: "preserve-3d",
          }}
          className={`relative aspect-[3/4] w-[310px] touch-none sm:w-[368px] ${
            dragging ? "cursor-grabbing" : "cursor-grab"
          }`}
        >
          <motion.div
            animate={{ rotateY: flipped ? 180 : 0 }}
            transition={{ type: "spring", stiffness: 170, damping: 20 }}
            style={{ transformStyle: "preserve-3d" }}
            className="relative h-full w-full"
          >
          {/* ================= CARD FRONT ================= */}
          <div
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
            }}
            className={`absolute inset-0 overflow-hidden rounded-[22px] bg-gradient-to-br ${borderGradient} p-[6px] shadow-[0_30px_90px_-15px_rgba(56,189,248,0.45),0_0_45px_rgba(232,121,249,0.28)]`}
          >
            {/* Inner Dark Metallic Frame */}
            <div className="relative h-full w-full overflow-hidden rounded-[17px] bg-slate-950">
              {/* Layer 1: Background Nebula */}
              <div
                className={`absolute inset-0 ${
                  finish === "gold"
                    ? "bg-[radial-gradient(circle_at_50%_30%,#422006,#09090b_78%)]"
                    : finish === "pearl"
                      ? "bg-[radial-gradient(circle_at_50%_30%,#1e293b,#09090b_78%)]"
                      : "bg-[radial-gradient(circle_at_50%_30%,#172554,#09090b_78%)]"
                }`}
              />

              {/* Layer 2: Character Artwork with Parallax Depth */}
              <motion.div
                style={{ x: imgX, y: imgY }}
                className="absolute inset-x-2 top-11 bottom-24 overflow-hidden rounded-xl border border-white/15 shadow-inner"
              >
                <img
                  src={imageSrc}
                  alt="DeepSeek 大肥鱼 SSR 闪卡"
                  draggable={false}
                  className="h-full w-full scale-[1.04] object-cover"
                />
              </motion.div>

              {/* Layer 3: View-Angle Holographic Laser Foil */}
              <motion.div
                aria-hidden="true"
                style={{
                  backgroundPositionX: foilPosX,
                  backgroundPositionY: foilPosY,
                  backgroundSize: "240% 240%",
                }}
                className={`pointer-events-none absolute inset-0 mix-blend-color-dodge ${
                  finish === "holo"
                    ? "opacity-55 bg-[repeating-linear-gradient(125deg,rgba(34,211,238,0.55)_0%,rgba(232,121,249,0.55)_16%,rgba(250,204,21,0.55)_32%,rgba(52,211,153,0.55)_48%,rgba(56,189,248,0.55)_64%)]"
                    : finish === "gold"
                      ? "opacity-45 bg-[repeating-linear-gradient(125deg,rgba(253,224,71,0.55)_0%,rgba(245,158,11,0.25)_20%,rgba(254,240,138,0.6)_40%)]"
                      : "opacity-40 bg-[repeating-linear-gradient(135deg,rgba(255,255,255,0.55)_0%,rgba(186,230,253,0.4)_25%,rgba(251,207,232,0.45)_50%)]"
                }`}
              />

              {/* Dynamic Specular Sheen */}
              <motion.div
                aria-hidden="true"
                style={{ background: sheenBg }}
                className="pointer-events-none absolute inset-0 mix-blend-overlay"
              />

              {/* Layer 3.5: Twinkling Starlight Sparkles */}
              {SPARKLES.map((sp, i) => (
                <motion.div
                  key={i}
                  aria-hidden="true"
                  style={{ top: sp.top, left: sp.left }}
                  animate={{
                    scale: [0.4, 1.15, 0.4],
                    opacity: [0.25, 1, 0.25],
                    rotate: [0, 45, 0],
                  }}
                  transition={{
                    duration: 2.2,
                    delay: sp.delay,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                  className="pointer-events-none absolute text-white drop-shadow-[0_0_6px_rgba(255,255,255,0.9)]"
                >
                  <Sparkles style={{ width: sp.size, height: sp.size }} />
                </motion.div>
              ))}

              {/* Layer 4: Fixed Card Frame & SSR Typography */}
              <div className="pointer-events-none relative z-10 flex h-full flex-col justify-between p-3">
                {/* Top Header Bar */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-md bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-400 px-2 py-0.5 text-[11px] font-black tracking-wider text-zinc-950 shadow">
                      SSR
                    </span>
                    <span className="text-[11px] tracking-tighter text-amber-300 drop-shadow">
                      ★★★★★
                    </span>
                  </div>
                  <span className="rounded-full border border-sky-300/40 bg-sky-500/25 px-2.5 py-0.5 text-[10px] font-bold tracking-widest text-sky-100 backdrop-blur">
                    DEEPSEEK · AI
                  </span>
                </div>

                {/* Bottom Collector Nameplate */}
                <div className="rounded-xl border border-amber-200/25 bg-black/65 px-3 py-2.5 backdrop-blur-md">
                  <div className="flex items-baseline justify-between">
                    <span className="bg-gradient-to-r from-amber-200 via-white to-sky-200 bg-clip-text text-base font-extrabold tracking-wide text-transparent">
                      大肥鱼 · 深度思考娘
                    </span>
                    <span className="font-mono text-[10px] text-amber-300/90">
                      NO.001
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] leading-snug text-zinc-300">
                    「正在思考……」自动审核过滤水贴，提炼知识核心摘要。
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* ================= CARD BACK ================= */}
          <div
            style={{
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
            }}
            className={`absolute inset-0 overflow-hidden rounded-[22px] bg-gradient-to-br ${borderGradient} p-[6px] shadow-[0_30px_90px_-15px_rgba(99,102,241,0.45)]`}
          >
            <div className="relative flex h-full w-full flex-col items-center justify-center overflow-hidden rounded-[17px] bg-[radial-gradient(circle_at_center,#1e1b4b_0%,#09090b_82%)] p-6 text-center">
              <div className="absolute inset-4 rounded-xl border border-amber-300/25" />
              <div className="flex h-20 w-20 items-center justify-center rounded-full border border-sky-400/40 bg-sky-500/15 shadow-[0_0_40px_rgba(56,189,248,0.35)]">
                <Sparkles className="h-9 w-9 text-amber-200" />
              </div>
              <div className="mt-5 bg-gradient-to-r from-amber-200 via-white to-sky-200 bg-clip-text text-xl font-black tracking-[0.2em] text-transparent">
                PAPERSHARE
              </div>
              <div className="mt-1 text-[11px] tracking-[0.3em] text-sky-300/80 uppercase">
                SSR Collector Card
              </div>
              <p className="mt-6 max-w-[220px] text-xs leading-relaxed text-zinc-400">
                每一份认真分享的校园资料，都会在知识海洋里闪闪发光。
              </p>
              <div className="mt-8 font-mono text-[10px] tracking-widest text-amber-300/70">
                MIT OPEN SOURCE · YYY887/PAPERSHARE
              </div>
            </div>
          </div>
          </motion.div>
        </motion.div>

        {/* Controls Bar */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <div className="inline-flex items-center gap-1 rounded-full bg-white/10 p-1 backdrop-blur">
            {FINISH_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFinish(opt.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  finish === opt.id
                    ? "bg-white text-zinc-950 shadow"
                    : "text-zinc-300 hover:text-white"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-white/25"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>{flipped ? "翻回正面" : "翻转背面"}</span>
          </button>
        </div>

        <div className="mt-2.5 text-center text-xs text-zinc-400">
          拖动或移动鼠标转动闪卡视角 · 点击空白处或按 ESC 关闭
        </div>
      </motion.div>
    </motion.div>
  );
}
