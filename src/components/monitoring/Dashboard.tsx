import { useState, useEffect } from "react";
import { 
  Activity, 
  Cpu, 
  HardDrive, 
  Server, 
  AlertTriangle,
  RefreshCw,
  Wifi,
  WifiOff
} from "lucide-react";
import { MetricCard } from "./MetricCard";
import { AgentCard } from "./AgentCard";
import { ProcessTable } from "./ProcessTable";
import { SystemGauge } from "./SystemGauge";
import { AlertCard } from "./AlertCard";
import { Button } from "@/components/ui/button";
import { api, demoData, Agent, Process, Telemetry } from "@/lib/api";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

export function Dashboard() {
  const [agents, setAgents] = useState<Agent[]>(demoData.agents);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [processes, setProcesses] = useState<Process[]>(demoData.processes);
  const [systemStats, setSystemStats] = useState(demoData.system);
  const [alerts, setAlerts] = useState<Array<{
    id: string;
    type: string;
    severity: 'info' | 'warning' | 'critical';
    message: string;
    timestamp: number;
    agentId?: string;
  }>>([
    {
      id: '1',
      type: 'HIGH_CPU',
      severity: 'warning',
      message: 'CPU usage is 92.5% on prod-server-01',
      timestamp: Date.now() - 120000,
      agentId: 'demo-agent-1'
    },
    {
      id: '2',
      type: 'RUNAWAY_PROCESS',
      severity: 'critical',
      message: 'Process "chrome" (PID: 7890) is using 85.4% CPU',
      timestamp: Date.now() - 60000,
      agentId: 'demo-agent-2'
    }
  ]);
  const [isConnected, setIsConnected] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());

  // Simulate real-time updates
  useEffect(() => {
    const interval = setInterval(() => {
      // Simulate CPU fluctuation
      setSystemStats(prev => ({
        ...prev,
        cpu: {
          ...prev.cpu,
          currentLoad: Math.max(10, Math.min(95, prev.cpu.currentLoad + (Math.random() - 0.5) * 10))
        },
        memory: {
          ...prev.memory,
          usedPercent: Math.max(30, Math.min(90, prev.memory.usedPercent + (Math.random() - 0.5) * 5))
        }
      }));

      // Simulate process updates
      setProcesses(prev => prev.map(proc => ({
        ...proc,
        cpu: Math.max(0, Math.min(100, proc.cpu + (Math.random() - 0.5) * 5)),
        memoryPercent: Math.max(0, Math.min(20, proc.memoryPercent + (Math.random() - 0.5) * 0.5))
      })));

      setLastUpdate(new Date());
    }, 2000);

    return () => clearInterval(interval);
  }, []);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [agentsRes, processesRes] = await Promise.all([
        api.getAgents(),
        api.getLiveProcesses()
      ]);
      
      setAgents(agentsRes.agents);
      if (processesRes.data.length > 0) {
        const allProcesses = processesRes.data.flatMap(t => t.processes || []);
        setProcesses(allProcesses);
      }
      setIsConnected(true);
      toast.success("Connected to backend");
    } catch (error) {
      console.log("Using demo data - backend not available");
      setIsConnected(false);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKillProcess = async (pid: number) => {
    const agentId = selectedAgent || agents[0]?.agentId;
    if (!agentId) return;

    try {
      if (isConnected) {
        await api.killProcess(agentId, pid);
      }
      setProcesses(prev => prev.filter(p => p.pid !== pid));
      toast.success(`Process ${pid} terminated`);
    } catch (error) {
      toast.error("Failed to kill process");
    }
  };

  const handleAcknowledgeAlert = (alertId: string) => {
    setAlerts(prev => prev.filter(a => a.id !== alertId));
    toast.success("Alert acknowledged");
  };

  const onlineAgents = agents.filter(a => a.status === 'online').length;
  const totalProcesses = processes.length;
  const criticalAlerts = alerts.filter(a => a.severity === 'critical').length;

  return (
    <div className="min-h-screen bg-background grid-pattern">
      <div className="max-w-[1800px] mx-auto p-6 space-y-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
              <div className="p-2 rounded-lg bg-primary/10">
                <Activity className="w-6 h-6 text-primary" />
              </div>
              Process Monitor
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Real-time system monitoring dashboard
            </p>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 text-sm">
              {isConnected ? (
                <Wifi className="w-4 h-4 text-primary" />
              ) : (
                <WifiOff className="w-4 h-4 text-muted-foreground" />
              )}
              <span className={cn(
                "text-xs",
                isConnected ? "text-primary" : "text-muted-foreground"
              )}>
                {isConnected ? "Live" : "Demo Mode"}
              </span>
            </div>
            <span className="text-xs text-muted-foreground">
              Updated: {lastUpdate.toLocaleTimeString()}
            </span>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={fetchData}
              disabled={isLoading}
            >
              <RefreshCw className={cn("w-4 h-4 mr-2", isLoading && "animate-spin")} />
              Refresh
            </Button>
          </div>
        </header>

        {/* Metric Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="Online Agents"
            value={onlineAgents}
            subtitle={`${agents.length} total registered`}
            icon={<Server className="w-5 h-5" />}
            color="primary"
          />
          <MetricCard
            title="CPU Usage"
            value={`${systemStats.cpu.currentLoad.toFixed(1)}%`}
            subtitle={`${systemStats.cpu.cpuCount} cores`}
            icon={<Cpu className="w-5 h-5" />}
            color="cpu"
            trend={{ value: 2.3, isPositive: false }}
          />
          <MetricCard
            title="Memory Usage"
            value={`${systemStats.memory.usedPercent.toFixed(1)}%`}
            subtitle="8.5 GB / 16 GB"
            icon={<HardDrive className="w-5 h-5" />}
            color="memory"
          />
          <MetricCard
            title="Active Alerts"
            value={criticalAlerts}
            subtitle={`${alerts.length} total alerts`}
            icon={<AlertTriangle className="w-5 h-5" />}
            color={criticalAlerts > 0 ? "destructive" : "warning"}
          />
        </div>

        {/* Main Content */}
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar - Agents List */}
          <div className="lg:col-span-1 space-y-4">
            <div className="glass-card p-4">
              <h2 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <Server className="w-4 h-4 text-primary" />
                Connected Agents
              </h2>
              <div className="space-y-3">
                {agents.map(agent => (
                  <AgentCard
                    key={agent.agentId}
                    agent={agent}
                    isSelected={selectedAgent === agent.agentId}
                    onClick={() => setSelectedAgent(
                      selectedAgent === agent.agentId ? null : agent.agentId
                    )}
                  />
                ))}
              </div>
            </div>

            {/* Alerts */}
            <div className="glass-card p-4">
              <h2 className="text-sm font-semibold text-foreground mb-4 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-warning" />
                Recent Alerts
              </h2>
              <div className="space-y-3">
                {alerts.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No active alerts
                  </p>
                ) : (
                  alerts.slice(0, 5).map(alert => (
                    <AlertCard 
                      key={alert.id} 
                      alert={alert}
                      onAcknowledge={handleAcknowledgeAlert}
                    />
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Main Area */}
          <div className="lg:col-span-3 space-y-6">
            {/* System Gauges */}
            <div className="glass-card p-6">
              <h2 className="text-sm font-semibold text-foreground mb-6">
                System Overview
              </h2>
              <div className="flex flex-wrap justify-center gap-8">
                <SystemGauge
                  label="CPU"
                  value={systemStats.cpu.currentLoad}
                  color="cpu"
                  size="lg"
                />
                <SystemGauge
                  label="Memory"
                  value={systemStats.memory.usedPercent}
                  color="memory"
                  size="lg"
                />
                <SystemGauge
                  label="Disk"
                  value={68}
                  color="disk"
                  size="lg"
                />
                <SystemGauge
                  label="Network"
                  value={35}
                  color="network"
                  size="lg"
                />
              </div>
              
              <div className="mt-6 grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-2xl font-bold text-foreground">{totalProcesses}</p>
                  <p className="text-xs text-muted-foreground">Total Processes</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">
                    {systemStats.loadAverage[0].toFixed(2)}
                  </p>
                  <p className="text-xs text-muted-foreground">Load Average (1m)</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-foreground">
                    {Math.floor(Math.random() * 100 + 50)}
                  </p>
                  <p className="text-xs text-muted-foreground">Active Connections</p>
                </div>
              </div>
            </div>

            {/* Process Table */}
            <div className="glass-card p-6">
              <h2 className="text-sm font-semibold text-foreground mb-4">
                Running Processes
                {selectedAgent && (
                  <span className="text-muted-foreground font-normal ml-2">
                    — {agents.find(a => a.agentId === selectedAgent)?.hostname}
                  </span>
                )}
              </h2>
              <ProcessTable 
                processes={processes}
                onKill={handleKillProcess}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
