/*
 * app.js
 *
 * JavaScript logic for the landing page. Handles starting the exam and
 * toggling the informational panel. Separating this logic into its own
 * file keeps index.html clean and improves maintainability.
 */

document.addEventListener('DOMContentLoaded', () => {
  const startBtn = document.getElementById('startBtn');
  const toggleInfoBtn = document.getElementById('toggleInfoBtn');
  const infoPanel = document.getElementById('infoPanel');

  // Redirect the user to the exam page when clicking the primary button
  startBtn?.addEventListener('click', () => {
    // Use relative path so it works on GitHub Pages without specifying domain
    window.location.href = 'exam.html';
  });

  // Toggle the explanatory panel visibility on secondary button click
  toggleInfoBtn?.addEventListener('click', () => {
    const isHidden = infoPanel.classList.toggle('hidden');
    // Update ARIA state for accessibility
    toggleInfoBtn.setAttribute('aria-expanded', String(!isHidden));
    infoPanel.setAttribute('aria-hidden', String(isHidden));
  });
});
