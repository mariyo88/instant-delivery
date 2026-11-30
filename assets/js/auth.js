import { Clerk } from 'https://esm.sh/@clerk/clerk-js';

// TODO: zamijeniti s pk_live_ keyem kada Clerk SSL certifikat bude propagiran
const PUBLISHABLE_KEY = 'pk_test_bmV4dC1tb2NjYXNpbi0zNjEuY2xlcmsuYWNjb3VudHMuZGV2JA';

// Deriviramo Clerk Frontend API domenu iz publishable keya
const clerkDomain = atob(PUBLISHABLE_KEY.split('_')[2]).slice(0, -1);

// Učitavamo @clerk/ui s Clerk CDN-a — sadrži UI komponente (modal, forme)
await new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = `https://${clerkDomain}/npm/@clerk/ui@1/dist/ui.browser.js`;
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.onload = resolve;
  script.onerror = () => reject(new Error('[auth] Nije moguće učitati @clerk/ui bundle'));
  document.head.appendChild(script);
});

const clerk = new Clerk(PUBLISHABLE_KEY);
await clerk.load({
  ui: { ClerkUI: window.__internal_ClerkUICtor },
  appearance: {
    variables: {
      colorPrimary: '#6E46F5',
      colorTextOnPrimaryBackground: '#ffffff',
      borderRadius: '0.75rem',
      fontFamily: '"Poppins", sans-serif',
    }
  }
});

const container = document.getElementById('clerk-auth');
if (container) {
  if (clerk.isSignedIn) {
    clerk.mountUserButton(container);
  } else {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'clerk-signin-btn';
    btn.innerHTML = '<i class="fas fa-user" aria-hidden="true"></i><span>Prijavi se</span>';
    btn.addEventListener('click', () => clerk.openSignIn());
    container.appendChild(btn);
  }
}
