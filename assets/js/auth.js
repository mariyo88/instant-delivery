import { Clerk } from 'https://esm.sh/@clerk/clerk-js';

const PUBLISHABLE_KEY = 'pk_live_Y2xlcmsuZmlyc3Rjb2RlLmluLnJzJA';

// Deriviramo Clerk Frontend API domenu iz publishable keya (clerk.firstcode.in.rs).
const clerkDomain = atob(PUBLISHABLE_KEY.split('_')[2]).slice(0, -1);

// Učitavamo @clerk/ui s Clerk CDN-a ako je dostupan;
// inače clerk.load() sam učitava UI internalno.
try {
  await new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://${clerkDomain}/npm/@clerk/ui@1/dist/ui.browser.js`;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
} catch {
  // UI bundle nije dostupan na ovoj domeni — Clerk će pokušati učitati UI internalno
  console.warn('[auth] @clerk/ui bundle nije dostupan, nastavljamo bez njega');
}

const clerk = new Clerk(PUBLISHABLE_KEY);
await clerk.load({
  ...(window.__internal_ClerkUICtor && { ui: { ClerkUI: window.__internal_ClerkUICtor } }),
  telemetry: false,
  appearance: {
    variables: {
      colorPrimary: '#6E46F5',
      colorTextOnPrimaryBackground: '#ffffff',
      borderRadius: '0.75rem',
      fontFamily: '"Poppins", sans-serif',
    }
  }
});

function renderAuthControls() {
  const container = document.getElementById('clerk-auth');
  if (!container) return;

  container.replaceChildren();
  if (clerk.isSignedIn) {
    clerk.mountUserButton(container);
    return;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'clerk-signin-btn';
  btn.innerHTML = '<i class="fas fa-user" aria-hidden="true"></i><span>Prijavi se</span>';
  btn.addEventListener('click', () => clerk.openSignIn());
  container.appendChild(btn);
}

const authListeners = new Set();

function notifyAuthListeners() {
  const signedIn = !!clerk.isSignedIn;
  authListeners.forEach((listener) => {
    try {
      listener(signedIn);
    } catch (error) {
      console.warn('[auth] listener failed', error);
    }
  });
}

window.FirstCodeAuth = {
  get isReady() {
    return true;
  },
  get isSignedIn() {
    return !!clerk.isSignedIn;
  },
  openSignIn() {
    clerk.openSignIn();
  },
  requireSignIn() {
    if (clerk.isSignedIn) return true;
    clerk.openSignIn();
    return false;
  },
  async getToken() {
    if (!clerk.isSignedIn || !clerk.session) return null;
    try {
      return await clerk.session.getToken();
    } catch (error) {
      console.warn('[auth] token failed', error);
      return null;
    }
  },
  getSessionId() {
    return clerk.session ? clerk.session.id : null;
  },
  onChange(listener) {
    if (typeof listener !== 'function') return () => {};
    authListeners.add(listener);
    listener(!!clerk.isSignedIn);
    return () => authListeners.delete(listener);
  }
};

let lastSignedIn = !!clerk.isSignedIn;

renderAuthControls();
notifyAuthListeners();
window.dispatchEvent(new CustomEvent('firstcode:auth-ready'));

clerk.addListener(() => {
  const signedIn = !!clerk.isSignedIn;
  if (signedIn !== lastSignedIn) {
    lastSignedIn = signedIn;
    renderAuthControls();
  }
  notifyAuthListeners();
});
