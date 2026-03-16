import { motion } from 'framer-motion';
import React from 'react';
import { cn } from '@/lib/utils';
import { AnimatedCounter } from './AnimatedCounter';

interface StatCardProps {
  title: string;
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  icon: React.ElementType;
  trend?: string;
  trendUp?: boolean;
  gradient: string;
  delay?: number;
}

export function StatCard({
  title,
  value,
  prefix = '',
  suffix = '',
  decimals = 0,
  icon: Icon,
  trend,
  trendUp,
  gradient,
  delay = 0,
}: StatCardProps) {
  return (
    <motion.div
      className="group relative cursor-default overflow-hidden rounded-[26px] border border-border/70 bg-card/90 p-5 backdrop-blur-xl card-hover"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4, ease: 'easeOut' }}
      whileHover={{ scale: 1.01 }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,hsl(var(--background)/0.28),transparent_38%,hsl(var(--background)/0.12)_100%)] dark:bg-[linear-gradient(180deg,rgba(255,255,255,0.03),transparent_34%,rgba(255,255,255,0.015)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_left,hsl(var(--primary)/0.12),transparent_34%),radial-gradient(circle_at_bottom_right,hsl(var(--accent)/0.12),transparent_32%)] opacity-80" />

      {/* Gradient background glow */}
      <div
        className={cn(
          'absolute -right-12 -top-12 h-36 w-36 rounded-full blur-3xl opacity-35 transition-opacity duration-500 group-hover:opacity-50',
          gradient
        )}
      />

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-border/80 to-transparent" />

      {/* Icon */}
      <div className={cn('relative mb-4 flex h-11 w-11 items-center justify-center rounded-2xl shadow-lg', gradient, 'opacity-95 shadow-black/10 dark:shadow-black/30')}>
        <Icon className="w-5 h-5 text-white" />
      </div>

      <div className="relative">
        <p className="mb-1 text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">
          {title}
        </p>
        <div className="text-[2rem] font-extrabold leading-none text-foreground">
          <AnimatedCounter
            value={value}
            prefix={prefix}
            suffix={suffix}
            decimals={decimals}
          />
        </div>
        {trend && (
          <p className={cn('mt-2 text-xs font-semibold', trendUp ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400')}>
            {trendUp ? '↑' : '↓'} {trend}
          </p>
        )}
      </div>
    </motion.div>
  );
}
