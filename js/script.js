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


// Contact popup and form: send messages to the private blog admin inbox.
const contactDialog = document.getElementById('contactMessageDialog');
const openContactButton = document.getElementById('contactOpenMessage');
const closeContactButton = document.getElementById('contactDialogClose');
if (contactDialog && openContactButton) {
  openContactButton.addEventListener('click', () => contactDialog.showModal());
  closeContactButton?.addEventListener('click', () => contactDialog.close());
  contactDialog.addEventListener('click', (event) => {
    if (event.target === contactDialog) contactDialog.close();
  });
}
const contactForm = document.getElementById('contactMessageForm');
if (contactForm) {
  const contactStatus = document.getElementById('contactFormStatus');
  const contactSubmit = contactForm.querySelector('button[type="submit"]');
  contactForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    contactStatus.textContent = 'Sending your message…';
    contactStatus.className = 'contact-form-status';
    contactSubmit.disabled = true;
    const formData = new FormData(contactForm);
    const payload = {
      name: String(formData.get('name') || '').trim(),
      email: String(formData.get('email') || '').trim(),
      message: String(formData.get('message') || '').trim(),
      website: String(formData.get('website') || '').trim()
    };
    try {
      const response = await fetch('https://aman-blog-admin-api.amanadhikari373.workers.dev/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not send your message. Please try again.');
      contactForm.reset();
      contactStatus.textContent = 'Message sent. Thank you for reaching out!';
      contactStatus.classList.add('success');
    } catch (error) {
      contactStatus.textContent = error.message || 'Something went wrong. Please try again.';
      contactStatus.classList.add('error');
    } finally {
      contactSubmit.disabled = false;
    }
  });
}
