import { cn } from "@/lib/utils";

interface SystemGaugeProps {
  label: string;
  value: number;
  max?: number;
  color: 'cpu' | 'memory' | 'disk' | 'network';
  size?: 'sm' | 'md' | 'lg';
  showPercentage?: boolean;
}

const colorClasses = {
  cpu: {
    stroke: 'stroke-cpu',
    text: 'text-cpu',
    bg: 'bg-cpu/10',
    fill: '#0ea5e9'
  },
  memory: {
    stroke: 'stroke-memory',
    text: 'text-memory',
    bg: 'bg-memory/10',
    fill: '#a855f7'
  },
  disk: {
    stroke: 'stroke-disk',
    text: 'text-disk',
    bg: 'bg-disk/10',
    fill: '#f59e0b'
  },
  network: {
    stroke: 'stroke-network',
    text: 'text-network',
    bg: 'bg-network/10',
    fill: '#22c55e'
  }
};

const sizeClasses = {
  sm: { width: 80, strokeWidth: 6, fontSize: 'text-lg' },
  md: { width: 120, strokeWidth: 8, fontSize: 'text-2xl' },
  lg: { width: 160, strokeWidth: 10, fontSize: 'text-3xl' }
};

export function SystemGauge({ 
  label, 
  value, 
  max = 100, 
  color, 
  size = 'md',
  showPercentage = true 
}: SystemGaugeProps) {
  const colors = colorClasses[color];
  const sizes = sizeClasses[size];
  const percentage = Math.min((value / max) * 100, 100);
  
  const radius = (sizes.width - sizes.strokeWidth) / 2;
  const circumference = radius * Math.PI * 2;
  const offset = circumference - (percentage / 100) * circumference;

  // Determine color based on value
  const getValueColor = () => {
    if (percentage > 90) return { stroke: '#ef4444', fill: '#ef4444' }; // red
    if (percentage > 75) return { stroke: '#f59e0b', fill: '#f59e0b' }; // amber
    return { stroke: colors.fill, fill: colors.fill };
  };

  const valueColor = getValueColor();

  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative" style={{ width: sizes.width, height: sizes.width }}>
        {/* Background circle */}
        <svg 
          className="transform -rotate-90"
          width={sizes.width} 
          height={sizes.width}
        >
          <circle
            cx={sizes.width / 2}
            cy={sizes.width / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={sizes.strokeWidth}
            className="text-muted/30"
          />
          {/* Value arc */}
          <circle
            cx={sizes.width / 2}
            cy={sizes.width / 2}
            r={radius}
            fill="none"
            stroke={valueColor.stroke}
            strokeWidth={sizes.strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-500 ease-out"
            style={{
              filter: `drop-shadow(0 0 8px ${valueColor.fill}40)`
            }}
          />
        </svg>
        
        {/* Center value */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className={cn(
            "font-bold font-mono",
            sizes.fontSize
          )} style={{ color: valueColor.fill }}>
            {showPercentage ? `${Math.round(percentage)}%` : value.toFixed(1)}
          </span>
        </div>
      </div>
      
      <span className="text-sm text-muted-foreground font-medium">{label}</span>
    </div>
  );
}
