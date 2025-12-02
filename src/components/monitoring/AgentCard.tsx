import { cn } from "@/lib/utils";
import { Agent } from "@/lib/api";
import { Server, Monitor, HardDrive } from "lucide-react";

interface AgentCardProps {
  agent: Agent;
  isSelected?: boolean;
  onClick?: () => void;
}

const platformIcons = {
  linux: Server,
  win32: Monitor,
  darwin: HardDrive,
};

export function AgentCard({ agent, isSelected, onClick }: AgentCardProps) {
  const Icon = platformIcons[agent.platform as keyof typeof platformIcons] || Server;
  const isOnline = agent.status === 'online';
  const timeSinceLastSeen = Date.now() - agent.lastSeen;
  const lastSeenText = timeSinceLastSeen < 60000 
    ? 'Just now' 
    : timeSinceLastSeen < 3600000 
      ? `${Math.floor(timeSinceLastSeen / 60000)}m ago`
      : `${Math.floor(timeSinceLastSeen / 3600000)}h ago`;

  return (
    <div 
      onClick={onClick}
      className={cn(
        "glass-card p-4 cursor-pointer transition-all duration-300",
        "hover:border-primary/50 hover:scale-[1.02]",
        isSelected && "border-primary ring-1 ring-primary/30"
      )}
    >
      <div className="flex items-center gap-3">
        <div className={cn(
          "p-2.5 rounded-lg",
          isOnline ? "bg-primary/10" : "bg-muted"
        )}>
          <Icon className={cn(
            "w-5 h-5",
            isOnline ? "text-primary" : "text-muted-foreground"
          )} />
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-semibold text-sm truncate">{agent.hostname}</h3>
            <div className={cn(
              "status-indicator flex-shrink-0",
              isOnline ? "status-online" : "status-offline"
            )} />
          </div>
          <p className="text-xs text-muted-foreground capitalize">
            {agent.platform === 'win32' ? 'Windows' : agent.platform}
          </p>
        </div>

        <div className="text-right">
          <p className="text-xs text-muted-foreground">
            {lastSeenText}
          </p>
          <p className="text-xs text-muted-foreground">
            {agent.telemetryCount.toLocaleString()} events
          </p>
        </div>
      </div>
    </div>
  );
}
