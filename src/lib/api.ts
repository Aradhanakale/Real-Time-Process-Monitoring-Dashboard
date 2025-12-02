/**
 * API Client for Process Monitor Backend
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

export interface Agent {
  agentId: string;
  hostname: string;
  platform: string;
  status: 'online' | 'offline';
  registeredAt: number;
  lastSeen: number;
  telemetryCount: number;
  version?: string;
}

export interface Process {
  pid: number;
  name: string;
  cmd: string;
  cpu: number;
  memory: number;
  memoryPercent: number;
  ppid: number;
  state: string;
  user: string;
  startTime?: number;
  agentId?: string;
  hostname?: string;
}

export interface SystemStats {
  timestamp: number;
  uptime: number;
  os: {
    platform: string;
    type: string;
    release: string;
    arch: string;
    hostname: string;
  };
  cpu: {
    currentLoad: number;
    currentLoadUser: number;
    currentLoadSystem: number;
    currentLoadIdle: number;
    cpuCount: number;
    cpuModel: string;
    perCore: Array<{ core: number; load: number }>;
  };
  memory: {
    total: number;
    used: number;
    free: number;
    usedPercent: number;
  };
  disks: Array<{
    fs: string;
    mount: string;
    type: string;
    size: number;
    used: number;
    available: number;
    usedPercent: number;
  }>;
  network: Array<{
    interface: string;
    rxBytes: number;
    txBytes: number;
    rxSec: number;
    txSec: number;
  }>;
  loadAverage: number[];
}

export interface Telemetry {
  agentId: string;
  hostname: string;
  timestamp: number;
  system: SystemStats | null;
  processes: Process[];
  processCount: number;
}

export interface Alert {
  id: string;
  agentId: string;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  timestamp: number;
  acknowledged: boolean;
}

export interface Stats {
  agents: {
    totalAgents: number;
    onlineAgents: number;
    offlineAgents: number;
    platforms: string[];
  };
  data: {
    activeAgents: number;
    totalDataPoints: number;
  };
  commands: {
    total: number;
    pending: number;
    completed: number;
    failed: number;
    timeout: number;
  };
  alerts: {
    totalAlerts: number;
    activeAlerts: number;
    acknowledgedAlerts: number;
  };
}

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options?.headers,
      },
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(error.error || `HTTP ${response.status}`);
    }

    return response.json();
  }

  // Agent endpoints
  async getAgents(): Promise<{ agents: Agent[] }> {
    return this.request('/api/agents/list');
  }

  async getAgent(agentId: string): Promise<{ agent: Agent; latestTelemetry: Telemetry }> {
    return this.request(`/api/agents/${agentId}`);
  }

  async getAgentStats(): Promise<{ stats: Stats['agents'] }> {
    return this.request('/api/agents/stats');
  }

  // Process endpoints
  async getLiveProcesses(agentId?: string): Promise<{ data: Telemetry[] }> {
    const query = agentId ? `?agentId=${agentId}` : '';
    return this.request(`/api/processes/live${query}`);
  }

  async getTopProcesses(metric: 'cpu' | 'memory' = 'cpu', limit: number = 10): Promise<{ processes: Process[] }> {
    return this.request(`/api/processes/top?metric=${metric}&limit=${limit}`);
  }

  async getProcessHistory(agentId: string): Promise<{ history: Array<{ timestamp: number; cpu: number; memory: number; processCount: number }> }> {
    return this.request(`/api/processes/history/${agentId}`);
  }

  // Control endpoints
  async killProcess(agentId: string, pid: number, signal: string = 'SIGTERM'): Promise<{ success: boolean; result: any }> {
    return this.request(`/api/processes/${agentId}/${pid}/kill`, {
      method: 'POST',
      body: JSON.stringify({ signal }),
    });
  }

  async restartProcess(agentId: string, pid: number, command: string): Promise<{ success: boolean; result: any }> {
    return this.request(`/api/processes/${agentId}/${pid}/restart`, {
      method: 'POST',
      body: JSON.stringify({ command }),
    });
  }

  async reniceProcess(agentId: string, pid: number, priority: number): Promise<{ success: boolean; result: any }> {
    return this.request(`/api/processes/${agentId}/${pid}/renice`, {
      method: 'POST',
      body: JSON.stringify({ priority }),
    });
  }

  // Alert endpoints
  async getAlerts(agentId?: string): Promise<{ alerts: Alert[] }> {
    const query = agentId ? `?agentId=${agentId}` : '';
    return this.request(`/api/alerts${query}`);
  }

  async acknowledgeAlert(alertId: string): Promise<{ success: boolean }> {
    return this.request(`/api/alerts/${alertId}/acknowledge`, {
      method: 'POST',
    });
  }

  // Stats endpoint
  async getStats(): Promise<Stats> {
    const response = await this.request<{ success: boolean } & Stats>('/api/stats');
    return response;
  }

  // Health check
  async healthCheck(): Promise<{ status: string; timestamp: number; uptime: number }> {
    return this.request('/health');
  }
}

export const api = new ApiClient(API_BASE_URL);

// Demo data for when backend is not available
export const demoData = {
  agents: [
    {
      agentId: 'demo-agent-1',
      hostname: 'prod-server-01',
      platform: 'linux',
      status: 'online' as const,
      registeredAt: Date.now() - 86400000,
      lastSeen: Date.now(),
      telemetryCount: 1250,
      version: '1.0.0'
    },
    {
      agentId: 'demo-agent-2',
      hostname: 'dev-workstation',
      platform: 'win32',
      status: 'online' as const,
      registeredAt: Date.now() - 172800000,
      lastSeen: Date.now() - 1000,
      telemetryCount: 890,
      version: '1.0.0'
    },
    {
      agentId: 'demo-agent-3',
      hostname: 'backup-server',
      platform: 'linux',
      status: 'offline' as const,
      registeredAt: Date.now() - 604800000,
      lastSeen: Date.now() - 300000,
      telemetryCount: 5420,
      version: '1.0.0'
    }
  ],
  processes: [
    { pid: 1234, name: 'node', cmd: 'node server.js', cpu: 45.2, memory: 256000000, memoryPercent: 3.2, ppid: 1, state: 'running', user: 'admin' },
    { pid: 5678, name: 'nginx', cmd: 'nginx: master process', cpu: 12.8, memory: 128000000, memoryPercent: 1.6, ppid: 1, state: 'running', user: 'www-data' },
    { pid: 9012, name: 'postgres', cmd: 'postgres: writer process', cpu: 8.5, memory: 512000000, memoryPercent: 6.4, ppid: 9000, state: 'running', user: 'postgres' },
    { pid: 3456, name: 'redis-server', cmd: 'redis-server *:6379', cpu: 2.1, memory: 64000000, memoryPercent: 0.8, ppid: 1, state: 'idle', user: 'redis' },
    { pid: 7890, name: 'chrome', cmd: 'chrome --type=renderer', cpu: 25.4, memory: 384000000, memoryPercent: 4.8, ppid: 7800, state: 'running-high', user: 'user' },
  ],
  system: {
    cpu: { currentLoad: 42.5, cpuCount: 8, cpuModel: 'Intel Core i7-10700' },
    memory: { total: 16000000000, used: 8500000000, free: 7500000000, usedPercent: 53.1 },
    loadAverage: [1.25, 1.50, 1.75]
  }
};
