export class NavaError extends Error {
  /** Where in the source the problem starts. */
  pos: number;
}

export interface CompileResult {
  code: string;
  /** The default export, or null when several components are exported. */
  main: string | null;
  names: string[];
  /** Exported components. */
  exported: string[];
  /** Exported state, derived, load and fn that live outside components. */
  shared: string[];
  /** What each export is, such as { items: 'state', add: 'fn' }. */
  kinds: Record<string, 'component' | 'state' | 'derived' | 'load' | 'fn'>;
  imports: string[];
}

export function compile(source: string, options?: {
  dev?: boolean;
  loose?: boolean;
  id?: string;
  /** The kinds of imported .nava files, by the path as written. See readModules. */
  modules?: Record<string, CompileResult['kinds']>;
}): CompileResult;

export function readModules(source: string, read: (path: string) => Promise<string | null>): Promise<Record<string, CompileResult['kinds']>>;
