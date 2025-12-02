import { useState } from "react";
import { cn } from "@/lib/utils";
import { Process } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { 
  ArrowUpDown, 
  MoreVertical, 
  XCircle, 
  RefreshCw,
  Gauge,
  Search
} from "lucide-react";
import { Input } from "@/components/ui/input";

interface ProcessTableProps {
  processes: Process[];
  onKill?: (pid: number) => void;
  onRenice?: (pid: number, priority: number) => void;
}

type SortKey = 'pid' | 'name' | 'cpu' | 'memoryPercent' | 'state';
type SortOrder = 'asc' | 'desc';

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function getCpuColor(cpu: number): string {
  if (cpu > 80) return 'text-destructive';
  if (cpu > 50) return 'text-warning';
  return 'text-cpu';
}

function getMemoryColor(percent: number): string {
  if (percent > 80) return 'text-destructive';
  if (percent > 50) return 'text-warning';
  return 'text-memory';
}

function getStateColor(state: string): string {
  switch (state) {
    case 'running-high': return 'bg-warning/20 text-warning';
    case 'running': return 'bg-primary/20 text-primary';
    case 'idle': return 'bg-muted text-muted-foreground';
    default: return 'bg-secondary text-secondary-foreground';
  }
}

export function ProcessTable({ processes, onKill, onRenice }: ProcessTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('cpu');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');
  const [search, setSearch] = useState('');

  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortOrder('desc');
    }
  };

  const filteredProcesses = processes.filter(proc => 
    proc.name.toLowerCase().includes(search.toLowerCase()) ||
    proc.cmd.toLowerCase().includes(search.toLowerCase()) ||
    proc.pid.toString().includes(search)
  );

  const sortedProcesses = [...filteredProcesses].sort((a, b) => {
    let aVal = a[sortKey];
    let bVal = b[sortKey];
    
    if (typeof aVal === 'string') {
      return sortOrder === 'asc' 
        ? aVal.localeCompare(bVal as string)
        : (bVal as string).localeCompare(aVal);
    }
    
    return sortOrder === 'asc' 
      ? (aVal as number) - (bVal as number)
      : (bVal as number) - (aVal as number);
  });

  const SortableHeader = ({ column, children }: { column: SortKey; children: React.ReactNode }) => (
    <TableHead 
      className="cursor-pointer hover:text-foreground transition-colors"
      onClick={() => handleSort(column)}
    >
      <div className="flex items-center gap-1">
        {children}
        <ArrowUpDown className={cn(
          "w-3.5 h-3.5",
          sortKey === column ? "text-primary" : "text-muted-foreground"
        )} />
      </div>
    </TableHead>
  );

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Search processes..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 bg-secondary/50 border-border"
        />
      </div>

      <div className="rounded-lg border border-border overflow-hidden">
        <div className="max-h-[500px] overflow-auto scrollbar-thin">
          <Table>
            <TableHeader className="sticky top-0 bg-card z-10">
              <TableRow className="border-border hover:bg-transparent">
                <SortableHeader column="pid">PID</SortableHeader>
                <SortableHeader column="name">Name</SortableHeader>
                <SortableHeader column="cpu">CPU</SortableHeader>
                <SortableHeader column="memoryPercent">Memory</SortableHeader>
                <SortableHeader column="state">State</SortableHeader>
                <TableHead className="w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedProcesses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    No processes found
                  </TableCell>
                </TableRow>
              ) : (
                sortedProcesses.map((proc, index) => (
                  <TableRow 
                    key={`${proc.pid}-${index}`}
                    className="border-border/50 hover:bg-secondary/30 transition-colors"
                  >
                    <TableCell className="font-mono text-sm text-muted-foreground">
                      {proc.pid}
                    </TableCell>
                    <TableCell>
                      <div className="max-w-[200px]">
                        <p className="font-medium text-sm truncate">{proc.name}</p>
                        <p className="text-xs text-muted-foreground truncate">{proc.cmd}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <span className={cn("font-mono text-sm font-medium", getCpuColor(proc.cpu))}>
                          {proc.cpu.toFixed(1)}%
                        </span>
                        <div className="metric-bar w-16">
                          <div 
                            className={cn("metric-bar-fill", proc.cpu > 80 ? "bg-destructive" : proc.cpu > 50 ? "bg-warning" : "bg-cpu")}
                            style={{ width: `${Math.min(proc.cpu, 100)}%` }}
                          />
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1">
                        <span className={cn("font-mono text-sm font-medium", getMemoryColor(proc.memoryPercent))}>
                          {proc.memoryPercent.toFixed(1)}%
                        </span>
                        <p className="text-xs text-muted-foreground">{formatBytes(proc.memory)}</p>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className={cn(
                        "px-2 py-0.5 rounded-full text-xs font-medium capitalize",
                        getStateColor(proc.state)
                      )}>
                        {proc.state.replace('-', ' ')}
                      </span>
                    </TableCell>
                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                            <MoreVertical className="h-4 w-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                          <DropdownMenuItem 
                            onClick={() => onKill?.(proc.pid)}
                            className="text-destructive focus:text-destructive"
                          >
                            <XCircle className="mr-2 h-4 w-4" />
                            Kill Process
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onRenice?.(proc.pid, 10)}>
                            <Gauge className="mr-2 h-4 w-4" />
                            Lower Priority
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => onRenice?.(proc.pid, -10)}>
                            <RefreshCw className="mr-2 h-4 w-4" />
                            Raise Priority
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      
      <p className="text-xs text-muted-foreground text-right">
        Showing {sortedProcesses.length} of {processes.length} processes
      </p>
    </div>
  );
}
