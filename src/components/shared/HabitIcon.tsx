import React from 'react';
import {
  Activity,
  Apple,
  Beef,
  Camera,
  CheckCircle2,
  ChefHat,
  Coffee,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Gauge,
  HeartPulse,
  Moon,
  NotebookPen,
  Pill,
  Sparkles,
  Sun,
  Target,
  Timer,
  Utensils,
  Zap,
  type LucideProps,
} from 'lucide-react';

const ICON_MAP: Record<string, React.ComponentType<LucideProps>> = {
  Activity,
  Apple,
  Beef,
  Camera,
  CheckCircle2,
  ChefHat,
  Coffee,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  Gauge,
  HeartPulse,
  Moon,
  NotebookPen,
  Pill,
  Sparkles,
  Sun,
  Target,
  Timer,
  Utensils,
  Zap,
};

export const AVAILABLE_ICONS = Object.keys(ICON_MAP);

export function HabitIcon({ name, className = 'w-5 h-5' }: { name: string; className?: string }) {
  const Icon = ICON_MAP[name] ?? CheckCircle2;
  return <Icon className={className} aria-hidden="true" />;
}
