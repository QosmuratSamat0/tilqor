import "@testing-library/jest-dom/vitest";

// jsdom has no modal dialogs yet.
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.open = true;
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.open = false;
  this.dispatchEvent(new Event("close"));
};

// jsdom only reports "not implemented" for scrolling.
window.scrollTo = () => {};
