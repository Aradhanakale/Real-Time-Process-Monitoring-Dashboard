import { cn } from "@/lib/utils";
import { ReactNode } from "react";

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: ReactNode;
  trend?: {
    value: number;
    isPositive: boolean;
  };
  color: 'primary' | 'cpu' | 'memory' | 'warning' | 'destructive';
  className?: string;
}

const colorMap = {
  primary: {
    bg: 'bg-primary/10',
    text: 'text-primary',
    glow: 'glow-green',
    bar: 'bg-primary'
  },
  cpu: {
    bg: 'bg-cpu/10',
    text: 'text-cpu',
    glow: 'glow-blue',
    bar: 'bg-cpu'
  },
  memory: {
    bg: 'bg-memory/10',
    text: 'text-memory',
    glow: 'glow-purple',
    bar: 'bg-memory'
  },
  warning: {
    bg: 'bg-warning/10',
    text: 'text-warning',
    glow: 'glow-warning',
    bar: 'bg-warning'
  },
  destructive: {
    bg: 'bg-destructive/10',
    text: 'text-destructive',
    glow: 'glow-danger',
    bar: 'bg-destructive'
  }
};

export function MetricCard({ title, value, subtitle, icon, trend, color, className }: MetricCardProps) {
  const colors = colorMap[color];

  return (
    <div className={cn(
      "glass-card p-5 transition-all duration-300 hover:scale-[1.02]",
      className
    )}>
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground font-medium">{title}</p>
          <div className="flex items-baseline gap-2">
            <span className={cn("text-3xl font-bold tracking-tight", colors.text)}>
              {value}
            </span>
            {trend && (
              <span className={cn(
                "text-xs font-medium",
                trend.isPositive ? "text-success" : "text-destructive"
              )}>
                {trend.isPositive ? '↑' : '↓'} {Math.abs(trend.value)}%
              </span>
            )}
          </div>
          {subtitle && (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
        <div className={cn(
          "p-3 rounded-xl",
          colors.bg
        )}>
          <div className={colors.text}>
            {icon}
          </div>
        </div>
      </div>
    </div>
  );
}
