import { motion, type HTMLMotionProps, type Variants } from "motion/react";
import { forwardRef, type ReactNode } from "react";

const fadeInUpVariants: Variants = {
  hidden: { opacity: 0, y: 12, filter: "blur(4px)" },
  visible: (i: number = 0) => ({
    opacity: 1,
    y: 0,
    filter: "blur(0px)",
    transition: {
      delay: i * 0.04,
      duration: 0.4,
      ease: [0.21, 0.47, 0.32, 0.98],
    },
  }),
};

interface FadeInProps extends HTMLMotionProps<"div"> {
  children: ReactNode;
  delay?: number;
}

export const FadeIn = forwardRef<HTMLDivElement, FadeInProps>(
  ({ children, delay = 0, ...rest }, ref) => (
    <motion.div
      ref={ref}
      custom={delay}
      initial="hidden"
      animate="visible"
      variants={fadeInUpVariants}
      {...rest}
    >
      {children}
    </motion.div>
  ),
);
FadeIn.displayName = "FadeIn";

interface StaggerProps {
  children: ReactNode;
  className?: string;
}

export const Stagger = ({ children, className }: StaggerProps) => (
  <motion.div
    initial="hidden"
    animate="visible"
    variants={{
      hidden: {},
      visible: {
        transition: { staggerChildren: 0.05 },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerItem = ({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 14, filter: "blur(4px)" },
      visible: {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        transition: { duration: 0.4, ease: [0.21, 0.47, 0.32, 0.98] },
      },
    }}
    className={className}
  >
    {children}
  </motion.div>
);
