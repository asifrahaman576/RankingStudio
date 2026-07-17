/**
 * BasePollingService — shared lifecycle management for all polling sub-services.
 * Provides: timer creation/destruction, typed listener sets, subscription cleanup.
 */
export abstract class BasePollingService<TState> {
  protected timer: number | null = null;
  protected listeners = new Set<(state: TState) => void>();

  /** Register a listener. Returns an unsubscribe function. */
  subscribe(listener: (state: TState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Stop the polling interval and clear the timer. */
  protected stopTimer(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Start a polling interval. Returns the timer ID. */
  protected startTimer(intervalMs: number, callback: () => void): void {
    if (this.timer !== null) return; // already running
    this.timer = window.setInterval(callback, intervalMs);
  }

  /** Emit state to all registered listeners. */
  protected emit(state: TState): void {
    const snapshot = state as TState;
    this.listeners.forEach((l) => l(snapshot));
  }

  /** Whether the polling timer is currently active. */
  get isPolling(): boolean {
    return this.timer !== null;
  }
}
