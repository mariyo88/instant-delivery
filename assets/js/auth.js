import { Clerk } from 'https://esm.sh/@clerk/clerk-js';

// TODO: zamijeniti s pk_live_ keyem kada Clerk SSL certifikat bude propagiran
const PUBLISHABLE_KEY = 'pk_test_bmV4dC1tb2NjYXNpbi0zNjEuY2xlcmsuYWNjb3VudHMuZGV2JA';

// UI bundle uvijek učitavamo s Clerk accounts CDN-a, ne s custom domene
// jer custom CNAME (clerk.firstcode.in.rs) ne servira npm bundles
const clerk = new Clerk(PUBLISHABLE_KEY);
await clerk.load({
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
