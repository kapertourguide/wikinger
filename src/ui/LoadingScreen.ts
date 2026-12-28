/** Ladeanzeige: steht schon in index.html, damit sie vor dem Skript zu sehen ist. */
export class LoadingScreen {
  private readonly root = document.getElementById("loading")!;
  private readonly bar = document.getElementById("loading-bar")!;

  /** Fortschritt von 0 bis 1. */
  progress(share: number): void {
    const percent = Math.round(share * 100);
    this.bar.style.transform = `scaleX(${share})`;
    this.bar.parentElement!.setAttribute("aria-valuenow", String(percent));
  }

  close(): void {
    this.root.remove();
  }
}
