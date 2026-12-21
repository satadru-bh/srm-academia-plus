import React from 'react';
import { motion, type Variants, useReducedMotion } from 'framer-motion';

export interface StaggerContainerProps {
  children?: React.ReactNode;
  className?: string;
  delay?: number;
  stagger?: number;
  /** Reveal when scrolled into viewport (amount: 'some' handles tall mobile grids safely) */
  viewportReveal?: boolean;
}

export interface StaggerItemProps {
  children?: React.ReactNode;
  className?: string;
  layout?: boolean | 'position' | 'size' | 'preserve-aspect';
}

const getContainerVariants = (delay: number = 0, stagger: number = 0.04, reduceMotion: boolean): Variants => ({
  hidden: { opacity: reduceMotion ? 1 : 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: reduceMotion ? 0 : stagger,
      delayChildren: delay,
    },
  },
});

const getItemVariants = (reduceMotion: boolean): Variants => ({
  hidden: {
    opacity: reduceMotion ? 1 : 0,
    y: reduceMotion ? 0 : 12,
  },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      type: 'spring',
      stiffness: 320,
      damping: 26,
    },
  },
});

export const StaggerContainer: React.FC<StaggerContainerProps> = ({
  children,
  className = '',
  delay = 0,
  stagger = 0.04,
  viewportReveal = false,
}) => {
  const shouldReduceMotion = !!useReducedMotion();
  const variants = getContainerVariants(delay, stagger, shouldReduceMotion);

  if (viewportReveal && !shouldReduceMotion) {
    return (
      <motion.div
        variants={variants}
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 'some' }}
        className={className}
      >
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      variants={variants}
      initial="hidden"
      animate="visible"
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const StaggerItem: React.FC<StaggerItemProps> = ({
  children,
  className = '',
  layout,
}) => {
  const shouldReduceMotion = !!useReducedMotion();
  const variants = getItemVariants(shouldReduceMotion);

  return (
    <motion.div variants={variants} layout={layout} className={className}>
      {children}
    </motion.div>
  );
};
