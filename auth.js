/*
 * PanTerra Partner Builder — auth layer
 *
 * Google OAuth via Supabase, restricted to PanTerra email domains,
 * plus a local demo account for presentations.
 *
 * SETUP: paste your Supabase project values below
 * (Supabase dashboard → Project Settings → API):
 *   SUPABASE_URL       e.g. https://abcd1234.supabase.co
 *   SUPABASE_ANON_KEY  the "anon public" key — safe to ship in frontend code
 */
var PTB = (function () {
  var SUPABASE_URL = 'https://one-page-builder-pantera-supabase-77770a-147-93-128-214.sslip.io';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpYXQiOjE3OTczNTI3MTEsImV4cCI6MTg5MzQ1NjAwMCwicm9sZSI6ImFub24iLCJpc3MiOiJzdXBhYmFzZSJ9.ys37PSh5k1clfPJetXWN42knW5di2tNCLcg2vzbkCAA';

  // Only accounts on these domains may sign in.
  var ALLOWED_DOMAINS = ['panterranetworks.com', 'gmail.com']; // gmail.com is temporary — remove after testing
  // Explicit exceptions — demo account + whitelisted partners until
  // @panterranetworks.com accounts exist.
  var ALLOWED_EMAILS = [
    'partner@demo.com',
    'yamunak@made-simpler.com'
  ];

  var configured =
    SUPABASE_URL.indexOf('YOUR-') !== 0 && SUPABASE_ANON_KEY.indexOf('YOUR-') !== 0;
  var client = null;
  if (configured && window.supabase && window.supabase.createClient) {
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }

  function domainOk(email) {
    var e = String(email || '').toLowerCase();
    if (ALLOWED_EMAILS.indexOf(e) !== -1) return true;
    var d = e.split('@').pop();
    return ALLOWED_DOMAINS.indexOf(d) !== -1;
  }

  function goLogin(err) {
    location.replace('login.html' + (err ? '?err=' + err : ''));
  }

  // Call at the top of every protected page.
  async function requireAuth() {
    if (client) {
      try {
        var res = await client.auth.getSession();
        var s = res && res.data && res.data.session;
        if (s) {
          if (!domainOk(s.user && s.user.email)) {
            await client.auth.signOut();
            goLogin('domain');
            return false;
          }
          localStorage.removeItem('ptb-auth'); // real session wins over a stale demo flag
          return true;
        }
      } catch (e) { /* fall through to the demo check */ }
    }
    if (localStorage.getItem('ptb-auth') === '1') return true; // demo account
    goLogin(); return false;
  }

  // Call on login.html — resolves the OAuth landing:
  //   'ok' → session exists and is allowed (go to index)
  //   'demo' → demo account flag (go to index)
  //   'rejected' → session landed but the email isn't allowed (signed out)
  //   'none' → nothing signed in
  async function landingCheck() {
    if (client) {
      try {
        var res = await client.auth.getSession();
        var s = res && res.data && res.data.session;
        if (s) {
          if (domainOk(s.user && s.user.email)) {
            localStorage.removeItem('ptb-auth');
            return 'ok';
          }
          try { await client.auth.signOut(); } catch (e) {}
          localStorage.removeItem('ptb-uicache');
          localStorage.removeItem('ptb-gphoto');
          return 'rejected';
        }
      } catch (e) {}
    }
    return localStorage.getItem('ptb-auth') === '1' ? 'demo' : 'none';
  }

  // Call on login.html — true when the visitor is already signed in.
  async function alreadyAuthed() {
    if (localStorage.getItem('ptb-auth') === '1') return true;
    if (!client) return false;
    try {
      var res = await client.auth.getSession();
      var s = res && res.data && res.data.session;
      return !!(s && domainOk(s.user && s.user.email));
    } catch (e) { return false; }
  }

  // Email + password sign-in (Supabase GoTrue). Rejects non-allowed
  // domains by signing straight back out.
  async function signInWithPassword(email, password) {
    if (!client) {
      throw new Error('Supabase is not configured yet — set SUPABASE_URL and SUPABASE_ANON_KEY in auth.js');
    }
    var res = await client.auth.signInWithPassword({ email: email, password: password });
    if (res.error) throw res.error;
    if (!domainOk(res.data && res.data.user && res.data.user.email)) {
      await client.auth.signOut();
      var e = new Error('Access is restricted to PanTerra accounts (@panterranetworks.com).');
      e.code = 'domain';
      throw e;
    }
    return res.data;
  }

  // Email + password sign-up (Supabase GoTrue). Non-allowed domains are
  // rejected before an account is created.
  async function signUp(name, email, password) {
    if (!client) {
      throw new Error('Supabase is not configured yet — set SUPABASE_URL and SUPABASE_ANON_KEY in auth.js');
    }
    if (!domainOk(email)) {
      var e = new Error('Access is restricted to PanTerra accounts (@panterranetworks.com).');
      e.code = 'domain';
      throw e;
    }
    var res = await client.auth.signUp({
      email: email, password: password,
      options: { data: { full_name: name } }
    });
    if (res.error) throw res.error;
    return res.data;
  }

  // Verify the 6-digit code emailed after sign-up (GoTrue signup OTP).
  async function verifyEmailCode(email, token) {
    if (!client) {
      throw new Error('Supabase is not configured yet — set SUPABASE_URL and SUPABASE_ANON_KEY in auth.js');
    }
    var res = await client.auth.verifyOtp({
      email: email,
      token: String(token || '').replace(/\s+/g, ''),
      type: 'signup'
    });
    if (res.error) throw res.error;
    var em = (res.data && res.data.user && res.data.user.email) || email;
    if (!domainOk(em)) {
      try { await client.auth.signOut(); } catch (e2) {}
      var e = new Error('Access is restricted to PanTerra accounts (@panterranetworks.com).');
      e.code = 'domain';
      throw e;
    }
    return res.data;
  }

  // Resend the sign-up verification email.
  async function resendSignupCode(email) {
    if (!client) {
      throw new Error('Supabase is not configured yet — set SUPABASE_URL and SUPABASE_ANON_KEY in auth.js');
    }
    var res = await client.auth.resend({ type: 'signup', email: email });
    if (res.error) throw res.error;
  }

  function signInWithGoogle() {
    if (!client) {
      return Promise.reject(new Error(
        'Supabase is not configured yet — set SUPABASE_URL and SUPABASE_ANON_KEY in auth.js'));
    }
    return client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: location.origin + '/login.html' }
    });
  }

  function firstOf(s) {
    var t = String(s || '').split(/[\s._-]+/).filter(Boolean)[0] || '';
    return t ? t.charAt(0).toUpperCase() + t.slice(1) : '';
  }

  // Signed-in user info: { name, full, email } (demo → partner@demo.com).
  // A locally saved display name (ptb-name) always wins.
  async function userInfo() {
    var saved = localStorage.getItem('ptb-name') || '';
    if (!client) {
      if (localStorage.getItem('ptb-auth') === '1') {
        var dn = saved || 'Partner';
        return { name: firstOf(dn) || dn, full: dn, email: localStorage.getItem('ptb-email') || 'partner@demo.com' };
      }
      return null;
    }
    try {
      var res = await client.auth.getSession();
      var u = res && res.data && res.data.session && res.data.session.user;
      if (!u) {
        if (localStorage.getItem('ptb-auth') === '1') {
          var dn2 = saved || 'Partner';
          return { name: firstOf(dn2) || dn2, full: dn2, email: localStorage.getItem('ptb-email') || 'partner@demo.com' };
        }
        return null;
      }
      localStorage.removeItem('ptb-auth'); // real session wins over a stale demo flag
      var md = u.user_metadata || {};
      var n = firstOf(md.given_name || md.full_name || md.name || '') ||
              firstOf(String(u.email || '').split('@')[0]);
      var full = md.full_name || md.name || n || 'Partner';
      if (saved) { n = firstOf(saved); full = saved; }
      // Google photo can live in user_metadata or the identity record.
      var av = md.avatar_url || md.picture || '';
      if (!av) {
        var ids = u.identities || [];
        for (var k = 0; k < ids.length; k++) {
          var d = ids[k].identity_data || {};
          av = d.avatar_url || d.picture || '';
          if (av) break;
        }
      }
      return { name: n || 'Partner', full: full,
               email: localStorage.getItem('ptb-email') || u.email || '',
               avatar: av };
    } catch (e) { return null; }
  }

  async function userName() {
    var i = await userInfo();
    return i ? i.name : '';
  }

  // Update the display name (Supabase user_metadata when connected,
  // local override otherwise so it takes effect immediately).
  async function updateProfile(name) {
    name = String(name || '').trim();
    if (!name) throw new Error('Name cannot be empty.');
    localStorage.setItem('ptb-name', name);
    if (client && localStorage.getItem('ptb-auth') !== '1') {
      var res = await client.auth.updateUser({ data: { full_name: name } });
      if (res && res.error) throw res.error;
    }
  }

  // Update the sign-in email. Stored locally so it takes effect
  // immediately; Supabase sends a confirmation link when connected.
  async function updateEmail(email) {
    email = String(email || '').trim();
    if (!/.+@.+\..+/.test(email)) throw new Error('Enter a valid email address.');
    localStorage.setItem('ptb-email', email);
    if (client && localStorage.getItem('ptb-auth') !== '1') {
      var res = await client.auth.updateUser({ email: email });
      if (res && res.error) throw res.error;
    }
  }

  // Update the password. Demo accounts store it locally;
  // Google/Supabase users go through updateUser.
  async function updatePassword(pw) {
    pw = String(pw || '');
    if (pw.length < 6) throw new Error('Password must be at least 6 characters.');
    if (localStorage.getItem('ptb-auth') === '1') {
      localStorage.setItem('ptb-pw', pw);
      return;
    }
    if (!client) throw new Error('Supabase is not configured yet.');
    var res = await client.auth.updateUser({ password: pw });
    if (res && res.error) throw res.error;
  }

  async function signOut() {
    localStorage.removeItem('ptb-auth');
    localStorage.removeItem('ptb-name');
    localStorage.removeItem('ptb-pw');
    localStorage.removeItem('ptb-gphoto');
    localStorage.removeItem('ptb-uicache');
    try { if (client) await client.auth.signOut(); } catch (e) {}
    location.replace('login.html');
  }

  return {
    requireAuth: requireAuth,
    alreadyAuthed: alreadyAuthed,
    landingCheck: landingCheck,
    userName: userName,
    userInfo: userInfo,
    signInWithGoogle: signInWithGoogle,
    signInWithPassword: signInWithPassword,
    signUp: signUp,
    verifyEmailCode: verifyEmailCode,
    resendSignupCode: resendSignupCode,
    updateProfile: updateProfile,
    updateEmail: updateEmail,
    updatePassword: updatePassword,
    signOut: signOut,
    configured: configured
  };
})();
