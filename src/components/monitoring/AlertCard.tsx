import { cn } from "@/lib/utils";
import { Alert } from "@/lib/api";
import { AlertTriangle, AlertCircle, Info, Check } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AlertCardProps {
  alert: {
    id: string;
    type: string;
    severity: 'info' | 'warning' | 'critical';
    message: string;
    timestamp: number;
    acknowledged?: boolean;
    agentId?: string;
  };
  onAcknowledge?: (id: string) => void;
}

const severityConfig = {
  info: {
    icon: Info,
    bg: 'bg-cpu/10',
    border: 'border-cpu/30',
    text: 'text-cpu',
    badge: 'bg-cpu/20 text-cpu'
  },
  warning: {
    icon: AlertTriangle,
    bg: 'bg-warning/10',
    border: 'border-warning/30',
    text: 'text-warning',
    badge: 'bg-warning/20 text-warning'
  },
  critical: {
    icon: AlertCircle,
    bg: 'bg-destructive/10',
    border: 'border-destructive/30',
    text: 'text-destructive',
    badge: 'bg-destructive/20 text-destructive'
  }
};

export function AlertCard({ alert, onAcknowledge }: AlertCardProps) {
  const config = severityConfig[alert.severity];
  const Icon = config.icon;
  
  const timeAgo = () => {
    const diff = Date.now() - alert.timestamp;
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    return `${Math.floor(diff / 3600000)}h ago`;
  };

  return (
    <div className={cn(
      "glass-card p-4 border",
      config.border,
      alert.acknowledged && "opacity-50"
    )}>
      <div className="flex items-start gap-3">
        <div className={cn("p-2 rounded-lg", config.bg)}>
          <Icon className={cn("w-4 h-4", config.text)} />
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className={cn(
              "text-xs font-medium px-2 py-0.5 rounded-full uppercase",
              config.badge
            )}>
              {alert.type.replace(/_/g, ' ')}
            </span>
            <span className="text-xs text-muted-foreground">{timeAgo()}</span>
          </div>
          <p className="text-sm text-foreground">{alert.message}</p>
          {alert.agentId && (
            <p className="text-xs text-muted-foreground mt-1">
              Agent: {alert.agentId}
            </p>
          )}
        </div>

        {!alert.acknowledged && onAcknowledge && (
          <Button 
            variant="ghost" 
            size="sm"
            onClick={() => onAcknowledge(alert.id)}
            className="flex-shrink-0"
          >
            <Check className="w-4 h-4" />
          </Button>
        )}
      </div>
    </div>
  );
}
