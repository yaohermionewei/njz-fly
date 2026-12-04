/** Measure after viewport changes when the older WebView has no ResizeObserver. */
export function watchLayout(update: () => void, ...elements: Element[]) {
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(update);
    elements.forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }
  window.addEventListener('resize', update);
  return () => window.removeEventListener('resize', update);
}
