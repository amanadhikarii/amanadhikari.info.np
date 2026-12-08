const menuToggle = document.getElementById('menuToggle');
const primaryNav = document.getElementById('primaryNav');

if (menuToggle && primaryNav) {
  menuToggle.addEventListener('click', () => {
    const isOpen = primaryNav.classList.toggle('open');
    menuToggle.setAttribute('aria-expanded', String(isOpen));
    menuToggle.setAttribute('aria-label', isOpen ? 'Close navigation' : 'Open navigation');
  });

  primaryNav.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      primaryNav.classList.remove('open');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.setAttribute('aria-label', 'Open navigation');
    });
  });
}


// Gentle scroll reveal for section headings and content; respects reduced-motion settings.
if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.body.classList.add('reveal-ready');
  const revealItems = document.querySelectorAll(
    '.section-heading, .timeline-item, .skill-card, .project-card, .credential'
  );
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        currentObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  revealItems.forEach((item) => observer.observe(item));
}


// Academic project cards open an accessible detail popup.
document.querySelectorAll('#projects .cv-project-grid .project-card').forEach((card) => {
  const openButton = document.createElement('button');
  openButton.type = 'button';
  openButton.className = 'project-open-button';
  openButton.textContent = 'View project details ↗';
  card.appendChild(openButton);

  openButton.addEventListener('click', () => {
    let dialog = document.querySelector('.project-detail-dialog');
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'project-detail-dialog';
      dialog.setAttribute('aria-label', 'Academic project details');
      document.body.appendChild(dialog);
    }
    const detail = card.cloneNode(true);
    detail.querySelector('.project-open-button')?.remove();
    dialog.innerHTML = '';
    const inner = document.createElement('div');
    inner.className = 'project-detail-inner';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'project-detail-close';
    close.setAttribute('aria-label', 'Close project details');
    close.textContent = '×';
    close.addEventListener('click', () => dialog.close());
    inner.append(close, detail);
    dialog.append(inner);
    dialog.showModal();
  });
});

document.addEventListener('click', (event) => {
  const dialog = event.target.closest('.project-detail-dialog');
  if (dialog && event.target === dialog) dialog.close();
});
