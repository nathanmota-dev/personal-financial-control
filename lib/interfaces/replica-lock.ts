/** Who holds a replica lock. A null field could not be read on this system. */
export interface LockOwner {
  pid: number;
  startedAt: string;
  /** Hash of the host name and machine id. */
  machine: string;
  /** Docker container id, which survives a restart of the same container. */
  container: string | null;
  /** Changes every time the computer starts. */
  boot: string | null;
  /** Process ids only mean the same process inside one namespace. */
  pidNamespace: string | null;
  /** Start of the process in clock ticks since boot, which tells a reused pid apart. */
  processStart: string | null;
}
