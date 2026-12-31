const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const easing = 'cubic-bezier(.2,.75,.25,1)';

export function reveal(elements, {step = 65, offset = 12, duration = 420} = {}) {
  if (reduce.matches) return;
  [...elements].forEach((element, index) => {
    if (!element || typeof element.animate !== 'function') return;
    const interactive = element.matches('button, a, input, textarea, form') || Boolean(element.querySelector('button, a, input, textarea, form'));
    const distance = interactive ? 0 : offset;
    element.animate([
      {opacity: interactive ? .45 : 0, transform: `translateY(${distance}px)`},
      {opacity: 1, transform: 'translateY(0)'}
    ], {duration, delay: Math.min(index, 6) * step, easing, fill: 'backwards'});
  });
}

export function revealOnView(groups) {
  if (reduce.matches) return;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      const children = groups.get(entry.target) || [entry.target];
      reveal(children);
    }
  }, {threshold: .12});
  for (const element of groups.keys()) observer.observe(element);
}

export function pulse(element) {
  if (reduce.matches || !element) return;
  element.animate([
    {transform: 'scale(1)'},
    {transform: 'scale(1.1)'},
    {transform: 'scale(1)'}
  ], {duration: 300, easing});
}
