/**
 * Helper to click the first existing, enabled match among an array of CSS selectors.
 * Returns true if an element was found and clicked, false otherwise.
 */
export function clickFirst(selectors: string[]): boolean {
  for (const selector of selectors) {
    try {
      const el = document.querySelector<HTMLElement>(selector);
      if (!el) continue;

      // Check for native disabled property, disabled attribute, or aria-disabled
      const isNativeDisabled = (el as HTMLButtonElement).disabled === true;
      const hasDisabledAttr = el.hasAttribute('disabled');
      const isAriaDisabled = el.getAttribute('aria-disabled') === 'true';

      if (isNativeDisabled || hasDisabledAttr || isAriaDisabled) {
        continue;
      }

      el.click();
      return true;
    } catch {
      // In case of any querySelector syntax issues or DOM error, proceed to next
      continue;
    }
  }

  return false;
}

