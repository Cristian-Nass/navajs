export class NavaError extends Error {
  /** Where in the source the problem starts. */
  pos: number;
}

export interface CompileResult {
  code: string;
  /** The default export, or null when several components are exported. */
  main: string | null;
  names: string[];
  exported: string[];
  imports: string[];
}

export function compile(source: string, options?: { dev?: boolean; loose?: boolean }): CompileResult;
