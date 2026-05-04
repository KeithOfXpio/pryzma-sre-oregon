export type EnvironmentMode = 'preflight' | 'production';

let runtimeEnvironmentMode: EnvironmentMode | null = null;

export function getEnvironmentMode(): EnvironmentMode {
  if (runtimeEnvironmentMode) {
    return runtimeEnvironmentMode;
  }
  const mode = process.env.PRYZMA_ENV_MODE?.toLowerCase();
  if (mode === 'production') {
    return 'production';
  }
  return 'preflight';
}

export function setEnvironmentMode(mode: EnvironmentMode): void {
  runtimeEnvironmentMode = mode;
  console.log(`[Environment] Mode changed to: ${mode}`);
}

export function clearEnvironmentModeOverride(): void {
  runtimeEnvironmentMode = null;
}

export function isPreflightMode(): boolean {
  return getEnvironmentMode() === 'preflight';
}

export function isProductionMode(): boolean {
  return getEnvironmentMode() === 'production';
}

export function isDemoMode(): boolean {
  return isPreflightMode();
}

export function isTestMode(): boolean {
  return false;
}

export function getEnvironmentModeLabel(): string {
  const mode = getEnvironmentMode();
  switch (mode) {
    case 'preflight': return 'Preflight Mode';
    case 'production': return 'Production Mode';
  }
}

export function getEnvironmentModeDescription(): string {
  const mode = getEnvironmentMode();
  switch (mode) {
    case 'preflight': return 'Validate only - no submission to DBHDS';
    case 'production': return 'Submit to DBHDS production';
  }
}

export function getEnvironmentModeColor(): string {
  const mode = getEnvironmentMode();
  switch (mode) {
    case 'preflight': return 'blue';
    case 'production': return 'green';
  }
}
