
export function supportsTopLayerExit(): boolean {
  if (typeof document === "undefined") {
    return false;
  }

  return (
    typeof HTMLDialogElement !== "undefined" &&
    "showModal" in HTMLDialogElement.prototype
  );
}

export function closeTopLayerDialog(
  dialog: HTMLDialogElement
): void {
  if (!dialog.open) {
    return;
  }

  dialog.close();
}
