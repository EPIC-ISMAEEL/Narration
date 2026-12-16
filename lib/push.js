import { SignJWT, importPKCS8 } from 'jose';
import { Device } from './models';

// Sends phone notifications through Firebase Cloud Messaging (HTTP v1) without extra packages.
// Needs the env var FIREBASE_SERVICE_ACCOUNT (the whole service-account JSON file, or the same JSON in base64).

let cached = { token: null, exp: 0 };

function account() {
  const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8'));
  } catch {
    console.error('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
    return null;
  }
}

async function accessToken(a) {
  if (cached.token && Date.now() < cached.exp) return cached.token;
  const key = await importPKCS8(a.private_key.replace(/\\n/g, '\n'), 'RS256');
  const now = Math.floor(Date.now() / 1000);
  const jwt = await new SignJWT({ scope: 'https://www.googleapis.com/auth/firebase.messaging' })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(a.client_email).setSubject(a.client_email).setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt(now).setExpirationTime(now + 3600).sign(key);
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  const j = await res.json();
  if (!j.access_token) throw new Error('Firebase sign-in failed: ' + (j.error_description || j.error));
  cached = { token: j.access_token, exp: Date.now() + (j.expires_in - 120) * 1000 };
  return cached.token;
}

export async function pushTo(userIds, text, href) {
  try {
    const a = account();
    if (!a) return;
    const devices = await Device.find({ user: { $in: userIds } }).lean();
    if (!devices.length) return;
    const at = await accessToken(a);
    await Promise.allSettled(devices.map(async (d) => {
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${a.project_id}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${at}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: {
          token: d.token,
          notification: { title: 'Narration', body: text },
          data: { href: href || '' },
          android: { priority: 'HIGH', notification: { channel_id: 'narration_alerts' } },
        } }),
      });
      if (res.status === 404) await Device.deleteOne({ _id: d._id }); // phone uninstalled the app
      else if (!res.ok) console.error('push rejected', res.status, await res.text());
    }));
  } catch (e) {
    console.error('push failed:', e.message);
  }
}
