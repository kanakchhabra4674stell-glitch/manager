// @vitest-environment jsdom
// Runtime validation coverage for: tutorial progress and first-visit completion
import { act, createRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  shouldShowTutorial,
  TutorialDialog,
} from "@/components/layout/TutorialDialog";

describe("FestRescue tutorial", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    window.localStorage.clear();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    window.localStorage.clear();
  });

  it("shows a first-visit tour, advances its steps, and remembers a skipped tour", () => {
    expect(shouldShowTutorial()).toBe(true);

    const onClose = vi.fn();
    act(() => {
      root.render(
        <MemoryRouter>
          <TutorialDialog
            open
            onClose={onClose}
            returnFocusRef={createRef<HTMLButtonElement>()}
          />
        </MemoryRouter>
      );
    });

    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain("Step 1 of 5");
    expect(container.querySelector("#tutorial-title")?.textContent).toBe(
      "Your operations at a glance"
    );

    const nextButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Next")
    );
    expect(nextButton).toBeDefined();
    act(() => nextButton?.click());
    expect(container.textContent).toContain("Step 2 of 5");
    expect(container.querySelector("#tutorial-title")?.textContent).toBe(
      "Keep the festival on schedule"
    );

    const skipButton = Array.from(container.querySelectorAll("button")).find((button) =>
      button.textContent?.includes("Skip tour")
    );
    act(() => skipButton?.click());
    expect(onClose).toHaveBeenCalledOnce();
    expect(shouldShowTutorial()).toBe(false);
  });
});
