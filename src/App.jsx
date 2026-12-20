import React, { useState, useEffect, useRef, useMemo } from 'react';

// ==================== FIREBASE CONFIG (REST - NO BUNDLER PKG NEEDED) ====================
const firebaseConfig =
  typeof __firebase_config !== 'undefined'
    ? JSON.parse(__firebase_config)
    : {
        apiKey: 'AIzaSyAEXOaoAq7rGosUXJk9hUchIrZ157TRPoA',
        authDomain: 'cineplay-app-1ab55.firebaseapp.com',
        projectId: 'cineplay-app-1ab55',
        storageBucket: 'cineplay-app-1ab55.firebasestorage.app',
        messagingSenderId: '641485966355',
        appId: '1:641485966355:web:50069ed66ac78d198203e6',
        measurementId: 'G-ZXXLKM4QN4'
      };
const appId = typeof __app_id !== 'undefined' ? __app_id : 'default-app-id';
const AUTH_SESSION_KEY = 'cineplay_fb_session';

const MONTHLY_PLAN_PRICE = 99;
const MONTHLY_PLAN_DAYS = 30;
const UPI_ID = 'q95403776@ybl';
const ADMIN_PIN = '6808';

// ==================== SAFE HELPERS ====================
const safeText = (v) => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v);
  return '';
};

const safeChild = (v) => {
  const txt = safeText(v);
  return txt || null;
};

const getSavedSession = () => {
  try {
    return JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) || 'null');
  } catch {
    return null;
  }
};

const saveSession = (session) => {
  try {
    if (session) localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(AUTH_SESSION_KEY);
  } catch {}
};

const getSubRemainingDays = (expiryMs) => {
  const exp = Number(expiryMs || 0);
  if (!exp || Date.now() >= exp) return 0;
  return Math.ceil((exp - Date.now()) / (1000 * 60 * 60 * 24));
};

const formatDate = (ms) => {
  if (!ms) return '—';
  try {
    return new Date(Number(ms)).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return '—';
  }
};

// ==================== FIREBASE REST HELPERS ====================
const fbAuthRequest = async (endpoint, payload) => {
  const res = await fetch(
    `https://identitytoolkit.googleapis.com/v1/${endpoint}?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }
  );
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || 'AUTHENTICATION_FAILED');
  }
  return data;
};

const fbSetFirestoreDoc = async (docPath, fieldsObj, idToken) => {
  const toValue = (v) => {
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === 'boolean') return { booleanValue: v };
    return { stringValue: String(v ?? '') };
  };
  const fields = Object.fromEntries(Object.entries(fieldsObj).map(([k, v]) => [k, toValue(v)]));
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/${docPath}`;
  const doPatch = (useToken) =>
    fetch(url, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(useToken && idToken ? { Authorization: `Bearer ${idToken}` } : {})
      },
      body: JSON.stringify({ fields })
    });
  try {
    let res = await doPatch(true);
    if (!res.ok && idToken) {
      res = await doPatch(false);
    }
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      console.error('Firestore PATCH failed:', docPath, res.status, errText);
    }
    return res.ok;
  } catch (err) {
    console.error('Firestore PATCH error:', docPath, err);
    return false;
  }
};

const fbGetFirestoreDoc = async (docPath, idToken) => {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/${docPath}`;
  let res = await fetch(url, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  });
  if (!res.ok && idToken) {
    res = await fetch(url);
  }
  if (!res.ok) return null;
  const data = await res.json();
  const fields = data.fields || {};
  const out = {};
  for (const [k, v] of Object.entries(fields)) {
    if ('stringValue' in v) out[k] = v.stringValue;
    else if ('integerValue' in v) out[k] = Number(v.integerValue);
    else if ('doubleValue' in v) out[k] = Number(v.doubleValue);
    else if ('booleanValue' in v) out[k] = Boolean(v.booleanValue);
  }
  return out;
};

const fbListRentals = async (uid, idToken) => {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/users/${encodeURIComponent(uid)}/rentals`;
  const res = await fetch(url, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.documents || []).map((d) => {
    const id = d.name.split('/').pop();
    const expiry = Number(d.fields?.expiry?.integerValue || d.fields?.expiry?.doubleValue || 0);
    const status = String(d.fields?.status?.stringValue || 'pending');
    const utrRef = String(d.fields?.utrRef?.stringValue || '');
    return { id, expiry, status, utrRef };
  });
};

const fbListAllRentalRequests = async (idToken) => {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/rental_requests`;
  const res = await fetch(url, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data.documents || []).map((d) => {
    const docId = d.name.split('/').pop();
    const f = d.fields || {};
    return {
      docId,
      uid: String(f.uid?.stringValue || ''),
      userEmail: String(f.userEmail?.stringValue || ''),
      movieId: String(f.movieId?.stringValue || ''),
      title: String(f.title?.stringValue || ''),
      amount: Number(f.amount?.integerValue ?? f.amount?.doubleValue ?? 49),
      rentHours: Number(f.rentHours?.integerValue ?? f.rentHours?.doubleValue ?? 48),
      utrRef: String(f.utrRef?.stringValue || ''),
      status: String(f.status?.stringValue || 'pending'),
      updatedAt: Number(f.updatedAt?.integerValue ?? f.updatedAt?.doubleValue ?? 0)
    };
  });
};

const fbListAllSubRequests = async (idToken) => {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/subscription_requests`;
  let res = await fetch(url, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  });
  if (!res.ok && idToken) {
    res = await fetch(url);
  }
  if (!res.ok) return [];
  const data = await res.json();
  return (data.documents || []).map((d) => {
    const docId = d.name.split('/').pop();
    const f = d.fields || {};
    return {
      docId,
      uid: safeText(f.uid?.stringValue),
      userName: safeText(f.userName?.stringValue || 'User'),
      userEmail: safeText(f.userEmail?.stringValue),
      amount: Number(f.amount?.integerValue ?? f.amount?.doubleValue ?? MONTHLY_PLAN_PRICE),
      utrRef: safeText(f.utrRef?.stringValue),
      status: safeText(f.status?.stringValue || 'pending'),
      expiry: Number(f.expiry?.integerValue ?? f.expiry?.doubleValue ?? 0),
      updatedAt: Number(f.updatedAt?.integerValue ?? f.updatedAt?.doubleValue ?? 0)
    };
  });
};

const fbListPromoCodes = async (idToken) => {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/public/data/promo_codes`;
  let res = await fetch(url, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  });
  if (!res.ok && idToken) {
    res = await fetch(url);
  }
  if (!res.ok) return [];
  const data = await res.json();
  return (data.documents || []).map((d) => {
    const f = d.fields || {};
    const code = safeText(f.code?.stringValue || d.name.split('/').pop()).toUpperCase();
    return {
      code,
      discount: Number(f.discount?.integerValue ?? f.discount?.doubleValue ?? 0),
      active: f.active?.booleanValue ?? true,
      updatedAt: Number(f.updatedAt?.integerValue ?? f.updatedAt?.doubleValue ?? 0)
    };
  });
};

const fbListMoviesCatalog = async (idToken) => {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/public/data/movies?pageSize=100`;
  let res = await fetch(url, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  });
  if (!res.ok && idToken) {
    res = await fetch(url);
  }
  if (!res.ok) return null;
  const data = await res.json();
  if (!data.documents) return [];
  return data.documents.map((d) => {
    const f = d.fields || {};
    const parseJson = (str, fallback) => {
      try {
        return JSON.parse(str || '');
      } catch {
        return fallback;
      }
    };
    return {
      id: safeText(f.id?.stringValue || d.name.split('/').pop()),
      title: safeText(f.title?.stringValue),
      type: safeText(f.type?.stringValue || 'Movie'),
      description: safeText(f.description?.stringValue),
      poster: safeText(f.poster?.stringValue),
      backdrop: safeText(f.backdrop?.stringValue),
      logo: safeText(f.logo?.stringValue),
      trailerUrl: safeText(f.trailerUrl?.stringValue),
      year: Number(f.year?.integerValue ?? f.year?.doubleValue ?? 2025),
      language: safeText(f.language?.stringValue || 'Telugu'),
      genre: safeText(f.genre?.stringValue || 'Action'),
      rating: Number(f.rating?.doubleValue ?? f.rating?.integerValue ?? 8.0),
      cast: safeText(f.cast?.stringValue),
      featured: Boolean(f.featured?.booleanValue),
      trending: Boolean(f.trending?.booleanValue),
      upcoming: Boolean(f.upcoming?.booleanValue),
      releaseDate: safeText(f.releaseDate?.stringValue),
      recentlyAdded: Boolean(f.recentlyAdded?.booleanValue),
      recentlyAddedText: safeText(f.recentlyAddedText?.stringValue || ''),
      isFree: Boolean(f.isFree?.booleanValue),
      enabled: f.enabled?.booleanValue !== false,
      sortOrder: Number(f.sortOrder?.integerValue ?? f.sortOrder?.doubleValue ?? 9999),
      updatedAt: Number(f.updatedAt?.integerValue ?? f.updatedAt?.doubleValue ?? 0),
      sources: parseJson(f.sourcesJson?.stringValue, []),
      subtitles: parseJson(f.subtitlesJson?.stringValue, []),
      seasons: parseJson(f.seasonsJson?.stringValue, [])
    };
  });
};

const fbSaveMovieCatalogDoc = async (movie, idToken) => {
  return fbSetFirestoreDoc(
    `artifacts/${appId}/public/data/movies/${encodeURIComponent(movie.id)}`,
    {
      id: safeText(movie.id),
      title: safeText(movie.title),
      type: safeText(movie.type || 'Movie'),
      description: safeText(movie.description),
      poster: safeText(movie.poster),
      backdrop: safeText(movie.backdrop),
      logo: safeText(movie.logo),
      trailerUrl: safeText(movie.trailerUrl),
      year: Number(movie.year) || 2025,
      language: safeText(movie.language || 'Telugu'),
      genre: safeText(movie.genre || 'Action'),
      rating: Number(movie.rating) || 8.0,
      cast: safeText(movie.cast),
      featured: Boolean(movie.featured),
      trending: Boolean(movie.trending),
      upcoming: Boolean(movie.upcoming),
      releaseDate: safeText(movie.releaseDate),
      isFree: Boolean(movie.isFree),
      recentlyAdded: Boolean(movie.recentlyAdded),
      recentlyAddedText: safeText(movie.recentlyAddedText || ''),
      enabled: movie.enabled !== false,
      sortOrder: Number(movie.sortOrder ?? 9999),
      updatedAt: Date.now(),
      sourcesJson: JSON.stringify(movie.sources || []),
      subtitlesJson: JSON.stringify(movie.subtitles || []),
      seasonsJson: JSON.stringify(movie.seasons || [])
    },
    idToken
  );
};

const fbDeleteMovieCatalogDoc = async (movieId, idToken) => {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/public/data/movies/${encodeURIComponent(movieId)}`;
  await fetch(url, {
    method: 'DELETE',
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  }).catch(() => {});
};

const fbSaveProgress = async (uid, idToken, key, time, duration = 0) => {
  if (!uid || !key) return;
  await fbSetFirestoreDoc(
    `artifacts/${appId}/users/${encodeURIComponent(uid)}/progress/${encodeURIComponent(key)}`,
    {
      key,
      time: Number(time) || 0,
      duration: Number(duration) || 0,
      updatedAt: Date.now()
    },
    idToken
  );
};

const fbGetProgress = async (uid, idToken, key) => {
  if (!uid || !key) return 0;
  const doc = await fbGetFirestoreDoc(
    `artifacts/${appId}/users/${encodeURIComponent(uid)}/progress/${encodeURIComponent(key)}`,
    idToken
  );
  return Number(doc?.time || 0);
};

const fbListProgress = async (uid, idToken) => {
  if (!uid) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/users/${encodeURIComponent(uid)}/progress`;
  let res = await fetch(url, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  });
  if (!res.ok && idToken) {
    res = await fetch(url);
  }
  if (!res.ok) return [];
  const data = await res.json();
  return (data.documents || []).map((d) => {
    const f = d.fields || {};
    return {
      key: safeText(f.key?.stringValue || d.name.split('/').pop()),
      time: Number(f.time?.doubleValue ?? f.time?.integerValue ?? 0)
    };
  });
};

const fbSavePromoCode = async (promo, idToken) => {
  const cleanCode = safeText(promo.code).trim().toUpperCase().replace(/\s+/g, '');
  if (!cleanCode) return false;
  return fbSetFirestoreDoc(
    `artifacts/${appId}/public/data/promo_codes/${encodeURIComponent(cleanCode)}`,
    {
      code: cleanCode,
      discount: Math.max(0, Number(promo.discount) || 0),
      active: promo.active !== false,
      updatedAt: Date.now()
    },
    idToken
  );
};

const fbDeletePromoCode = async (code, idToken) => {
  const cleanCode = safeText(code).trim().toUpperCase();
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/public/data/promo_codes/${encodeURIComponent(cleanCode)}`;
  await fetch(url, {
    method: 'DELETE',
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  }).catch(() => {});
};

// ==================== SUPPORT CHAT HELPERS (FIREBASE REST) ====================
const fbListChatThreads = async (idToken) => {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/public/data/support_chats?pageSize=100`;
  let res = await fetch(url, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  });
  if (!res.ok && idToken) res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  return (data.documents || []).map((d) => {
    const f = d.fields || {};
    return {
      uid: safeText(f.uid?.stringValue || d.name.split('/').pop()),
      userName: safeText(f.userName?.stringValue || 'User'),
      userEmail: safeText(f.userEmail?.stringValue || ''),
      lastMessage: safeText(f.lastMessage?.stringValue || ''),
      updatedAt: Number(f.updatedAt?.integerValue ?? f.updatedAt?.doubleValue ?? 0)
    };
  });
};

const fbListChatMessages = async (uid, idToken) => {
  if (!uid) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/public/data/support_chats/${encodeURIComponent(uid)}/messages?pageSize=200`;
  let res = await fetch(url, {
    headers: idToken ? { Authorization: `Bearer ${idToken}` } : {}
  });
  if (!res.ok && idToken) res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  const list = (data.documents || []).map((d) => {
    const f = d.fields || {};
    return {
      id: d.name.split('/').pop(),
      sender: safeText(f.sender?.stringValue || 'user'),
      text: safeText(f.text?.stringValue || ''),
      createdAt: Number(f.createdAt?.integerValue ?? f.createdAt?.doubleValue ?? 0)
    };
  });
  list.sort((a, b) => a.createdAt - b.createdAt);
  return list;
};

const fbSendChatMessage = async (uid, sender, text, userMeta, idToken) => {
  const cleanText = safeText(text).trim();
  if (!uid || !cleanText) return false;
  const now = Date.now();
  const msgId = `msg_${now}_${Math.floor(Math.random() * 1000)}`;
  await fbSetFirestoreDoc(
    `artifacts/${appId}/public/data/support_chats/${encodeURIComponent(uid)}`,
    {
      uid: safeText(uid),
      userName: safeText(userMeta?.name || 'User'),
      userEmail: safeText(userMeta?.email || ''),
      lastMessage: cleanText,
      updatedAt: now
    },
    idToken
  );
  return fbSetFirestoreDoc(
    `artifacts/${appId}/public/data/support_chats/${encodeURIComponent(uid)}/messages/${encodeURIComponent(msgId)}`,
    {
      sender: safeText(sender),
      text: cleanText,
      createdAt: now
    },
    idToken
  );
};

// ==================== INLINE SVG ICONS ====================
const Play = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polygon points="6 3 20 12 6 21 6 3" />
  </svg>
);
const Pause = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="6" y="4" width="4" height="16" />
    <rect x="14" y="4" width="4" height="16" />
  </svg>
);
const Volume2 = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
  </svg>
);
const VolumeX = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    <line x1="22" y1="9" x2="16" y2="15" />
    <line x1="16" y1="9" x2="22" y2="15" />
  </svg>
);
const Maximize = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M8 3H5a2 2 0 0 0-2 2v3" />
    <path d="M21 8V5a2 2 0 0 0-2-2h-3" />
    <path d="M3 16v3a2 2 0 0 0 2 2h3" />
    <path d="M16 21h3a2 2 0 0 0 2-2v-3" />
  </svg>
);
const Minimize = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M8 3v3a2 2 0 0 1-2 2H3" />
    <path d="M21 8h-3a2 2 0 0 1-2-2V3" />
    <path d="M3 16h3a2 2 0 0 1 2 2v3" />
    <path d="M16 21v-3a2 2 0 0 1 2-2h3" />
  </svg>
);
const Search = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="11" cy="11" r="8" />
    <path d="m21 21-4.3-4.3" />
  </svg>
);
const Plus = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M5 12h14" />
    <path d="M12 5v14" />
  </svg>
);
const Edit2 = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
  </svg>
);
const Trash2 = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 6h18" />
    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" />
    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" />
    <line x1="10" x2="10" y1="11" y2="17" />
    <line x1="14" x2="14" y1="11" y2="17" />
  </svg>
);
const X = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </svg>
);
const ChevronLeft = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="m15 18-6-6 6-6" />
  </svg>
);
const Tv = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="20" height="15" x="2" y="7" rx="2" ry="2" />
    <polyline points="17 2 12 7 7 2" />
  </svg>
);
const Shield = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
  </svg>
);
const Check = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M20 6 9 17l-5-5" />
  </svg>
);
const AlertCircle = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" x2="12" y1="8" y2="12" />
    <line x1="12" x2="12.01" y1="16" y2="16" />
  </svg>
);
const RotateCcw = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);
const RotateCw = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
  </svg>
);
const Loader2 = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
  </svg>
);
const LogOut = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" x2="9" y1="12" y2="12" />
  </svg>
);
const Sparkles = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z" />
  </svg>
);
const TrendingUp = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
    <polyline points="16 7 22 7 22 13" />
  </svg>
);
const Calendar = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="18" height="18" x="3" y="4" rx="2" ry="2" />
    <line x1="16" x2="16" y1="2" y2="6" />
    <line x1="8" x2="8" y1="2" y2="6" />
    <line x1="3" x2="21" y1="10" y2="10" />
  </svg>
);
const LinkIcon = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
  </svg>
);
const Copy = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
    <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
  </svg>
);
const RefreshCw = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
    <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
    <path d="M8 16H3v5" />
  </svg>
);
const UserIcon = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);
const MessageCircle = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
  </svg>
);

const LANGUAGES = ['Telugu', 'Tamil', 'Hindi', 'Malayalam', 'Kannada', 'English'];
const GENRES = ['Action', 'Drama', 'Sci-Fi', 'Thriller', 'Romance', 'Comedy', 'Horror', 'Adventure', 'Crime'];
const QUALITIES = ['360p', '480p', '720p', '1080p', '4K'];

const detectFormat = (url = '') => {
  const clean = url.split('?')[0].toLowerCase();
  if (clean.endsWith('.m3u8')) return 'HLS';
  if (clean.endsWith('.mpd')) return 'DASH';
  if (clean.endsWith('.webm')) return 'WEBM';
  if (clean.endsWith('.mkv')) return 'MKV';
  if (clean.endsWith('.mov') || clean.endsWith('.m4v') || clean.endsWith('.mp4')) return 'MP4';
  return 'DIRECT';
};

const SAMPLE_MOVIES = [
  {
    id: 'm_1797597565746',
    title: 'ENE Repeat',
    type: 'Movie',
    description:
      'The gang from Ee Nagaraniki Emaindi is back with Part 2, bringing the same chaos, friendships, and unfiltered love for life, but this time with plenty of unfinished business. As old bonds are tested and new adventures unfold, another unforgettable ride filled with fun, madness, and heartfelt moments begins.',
    poster:
      'https://occ-0-4619-2186.1.nflxso.net/dnm/api/v6/E8vDc_W8CLv7-yMQu8KMEC7Rrr8/AAAABVLClWjGL_54TjF-pngc4fCk0wULXNuly9P-7vd-lVkgVt0llyYoNp2twiwG3OUWrepYe0REkIBDxPPfx43NTAJocg5yvVqSis-a.webp?r=7ee',
    backdrop:
      'https://occ-0-4619-2186.1.nflxso.net/dnm/api/v6/E8vDc_W8CLv7-yMQu8KMEC7Rrr8/AAAABVLClWjGL_54TjF-pngc4fCk0wULXNuly9P-7vd-lVkgVt0llyYoNp2twiwG3OUWrepYe0REkIBDxPPfx43NTAJocg5yvVqSis-a.webp?r=7ee',
    trailerUrl: '',
    year: 2026,
    language: 'Telugu',
    genre: 'Comedy',
    rating: 8,
    cast: '',
    featured: true,
    trending: false,
    upcoming: false,
    releaseDate: '',
    isRentOnly: false,
    isFree: false,
    rentPrice: 49,
    rentHours: 48,
    enabled: true,
    sources: [
      {
        label: 'Mirror',
        quality: '1080p',
        url: 'https://pub-2d8e4ad60f3441a3af62250e07284151.r2.dev/ENE%20Repeat.mp4'
      }
    ],
    subtitles: [],
    seasons: [],
    logo:
      'https://occ-0-4619-2186.1.nflxso.net/dnm/api/v6/PDoBjt9dqX4c-jt8BV7fTSHOMzA/AAAABeMLfELNuvo3w8CGr0Q3okgo9hRELxjel1oreEEEiAB-ruo-cMgeLPr_qST_aN_nO4IhkNPo5sA-Us9XgWjwtsQ_9_lcfDpwU5WD231vptg.webp?r=49b'
  },
  {
    id: 'm_1797595286336',
    title: 'Orijinal',
    type: 'Movie',
    description:
      'Orijinal is a time-travel story that blends humour, fantasy, thriller, and emotion. At its heart is the unusual bond between two versions of the same person from different timelines, whose unexpected encounter leads to a unique journey of friendship, identity, and fate.',
    poster: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRLjr4v5nc7WMsfRN6yT_izSuykgwyKPYKuGeBCaVz1TA&s=10',
    backdrop: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcRLjr4v5nc7WMsfRN6yT_izSuykgwyKPYKuGeBCaVz1TA&s=10',
    trailerUrl: '',
    year: 2026,
    language: 'Telugu',
    genre: 'Drama',
    rating: 8,
    cast: '',
    featured: false,
    trending: false,
    upcoming: false,
    releaseDate: '',
    isRentOnly: false,
    isFree: true,
    rentPrice: 49,
    rentHours: 48,
    enabled: true,
    sources: [
      {
        label: 'Direct HD',
        quality: '1080p',
        url: 'https://pub-2d8e4ad60f3441a3af62250e07284151.r2.dev/Orijinal.mp4'
      }
    ],
    subtitles: [],
    seasons: [],
    logo: 'https://mena-img-cdn-lb.aws.playco.com/simplysouth/ORIJINALY2026MML/ORIJINALY2026MML-title-logo-en.png'
  }
];

// ==================== AUTH MODAL ====================
const AuthModal = ({ initialMode = 'login', onClose, onAuthSuccess }) => {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [gender, setGender] = useState('');
  const [dob, setDob] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleForgotPassword = async () => {
    setError('');
    setResetMessage('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Please enter your email address to reset your password.');
      return;
    }
    setSubmitting(true);
    try {
      await fbAuthRequest('accounts:sendOobCode', {
        requestType: 'PASSWORD_RESET',
        email: cleanEmail
      });
      setResetMessage(`Password reset link sent to ${cleanEmail}. Check your inbox or spam folder.`);
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('EMAIL_NOT_FOUND')) setError('No account found with this email address.');
      else if (msg.includes('INVALID_EMAIL')) setError('Please enter a valid email address.');
      else setError(msg || 'Failed to send password reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResetMessage('');
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password.trim()) {
      setError('Please enter email and password.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (mode === 'signup' && !name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (mode === 'signup' && !gender) {
      setError('Please select your gender.');
      return;
    }
    if (mode === 'signup' && !dob) {
      setError('Please select your date of birth.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signup') {
        const data = await fbAuthRequest('accounts:signUp', {
          email: cleanEmail,
          password,
          returnSecureToken: true
        });
        await fbAuthRequest('accounts:update', {
          idToken: data.idToken,
          displayName: name.trim(),
          returnSecureToken: true
        }).catch(() => {});
        const safeUser = {
          id: data.localId,
          name: name.trim(),
          gender,
          dob,
          email: cleanEmail,
          avatar: ''
        };
        saveSession({ ...safeUser, idToken: data.idToken, refreshToken: data.refreshToken });
        await fbSetFirestoreDoc(
          `artifacts/${appId}/users/${data.localId}/profile/info`,
          { ...safeUser, updatedAt: Date.now() },
          data.idToken
        );
        await fbSetFirestoreDoc(
          `artifacts/${appId}/public/data/user_directory/${encodeURIComponent(cleanEmail)}`,
          { uid: data.localId, name: safeUser.name, email: cleanEmail, updatedAt: Date.now() },
          data.idToken
        );
        onAuthSuccess(safeUser);
      } else {
        const data = await fbAuthRequest('accounts:signInWithPassword', {
          email: cleanEmail,
          password,
          returnSecureToken: true
        });
        const saved = getSavedSession();
        const sameUser = saved && saved.id === data.localId;
        const remoteProfile = await fbGetFirestoreDoc(
          `artifacts/${appId}/users/${data.localId}/profile/info`,
          data.idToken
        );
        const safeUser = {
          id: data.localId,
          name: safeText(remoteProfile?.name) || data.displayName || (sameUser && saved.name) || cleanEmail.split('@')[0],
          gender: safeText(remoteProfile?.gender) || (sameUser ? saved.gender || '' : ''),
          dob: safeText(remoteProfile?.dob) || (sameUser ? saved.dob || '' : ''),
          email: safeText(remoteProfile?.email) || data.email || cleanEmail,
          avatar: safeText(remoteProfile?.avatar) || (sameUser ? safeText(saved.avatar) : '')
        };
        saveSession({ ...safeUser, idToken: data.idToken, refreshToken: data.refreshToken });
        await fbSetFirestoreDoc(
          `artifacts/${appId}/public/data/user_directory/${encodeURIComponent(safeUser.email.toLowerCase())}`,
          { uid: safeUser.id, name: safeUser.name, email: safeUser.email.toLowerCase(), updatedAt: Date.now() },
          data.idToken
        );
        onAuthSuccess(safeUser);
      }
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('EMAIL_EXISTS')) setError('An account with this email already exists.');
      else if (msg.includes('CONFIGURATION_NOT_FOUND')) {
        setError('Firebase Auth not enabled yet. Open Firebase Console → Authentication → Get started → Enable Email/Password.');
      } else if (msg.includes('INVALID_LOGIN_CREDENTIALS') || msg.includes('INVALID_PASSWORD') || msg.includes('EMAIL_NOT_FOUND')) {
        setError('Invalid email or password.');
      } else setError(msg || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md bg-[#181818] border border-zinc-800 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-5"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-[#E50914] text-white transition"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1">
          <h2 className="text-2xl font-black text-white">
            {mode === 'signup' ? 'Create Account' : 'Sign In'}
          </h2>
          <p className="text-xs text-zinc-400">
            {mode === 'signup'
              ? 'Join CinePlay to save your watchlist and rentals.'
              : 'Welcome back! Log in to your CinePlay account.'}
          </p>
        </div>

        <div className="flex p-1 rounded-xl bg-zinc-900 border border-zinc-800">
          <button
            type="button"
            onClick={() => { setMode('signup'); setError(''); setResetMessage(''); }}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
              mode === 'signup' ? 'bg-[#E50914] text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Sign Up
          </button>
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); setResetMessage(''); }}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition ${
              mode === 'login' ? 'bg-[#E50914] text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Log In
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === 'signup' && (
            <>
              <input
                type="text"
                placeholder="Full Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-[#E50914] text-sm text-white outline-none"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-[#E50914] text-sm text-white outline-none"
                >
                  <option value="">Select Gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
                <input
                  type={dob ? 'date' : 'text'}
                  value={dob}
                  placeholder="Date of Birth"
                  onFocus={(e) => {
                    e.currentTarget.type = 'date';
                  }}
                  onBlur={(e) => {
                    if (!e.currentTarget.value) e.currentTarget.type = 'text';
                  }}
                  onChange={(e) => setDob(e.target.value)}
                  aria-label="Date of Birth"
                  title="Date of Birth"
                  className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-[#E50914] text-sm text-white placeholder:text-zinc-400 outline-none [color-scheme:dark]"
                />
              </div>
            </>
          )}
          <input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-[#E50914] text-sm text-white outline-none"
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-[#E50914] text-sm text-white outline-none"
          />
          {mode === 'login' && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={submitting}
                onClick={handleForgotPassword}
                className="text-xs text-zinc-400 hover:text-white transition disabled:opacity-60"
              >
                Forgot password?
              </button>
            </div>
          )}
          {error && <p className="text-xs text-red-400 font-medium">{error}</p>}
          {resetMessage && <p className="text-xs text-emerald-400 font-medium">{resetMessage}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-[#E50914] hover:bg-red-700 disabled:opacity-60 text-white font-bold text-sm transition"
          >
            {submitting ? 'Please wait...' : mode === 'signup' ? 'Create Account' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
};

// ==================== SUBSCRIPTION MODAL (₹99/MONTH) ====================
const SubscriptionModal = ({
  isOpen,
  onClose,
  currentUser,
  subStatus,
  subDaysLeft,
  subExpiry,
  promoCodes = [],
  basePlanPrice = MONTHLY_PLAN_PRICE,
  offerActive = false,
  offerLabel = '',
  offerValidUntil = '',
  onSubmitUtr,
  onActivateFreePromo
}) => {
  const [utr, setUtr] = useState('');
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [promoMsg, setPromoMsg] = useState('');
  const [msg, setMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const discountAmount = appliedPromo ? Math.min(basePlanPrice, Number(appliedPromo.discount) || 0) : 0;
  const finalPrice = Math.max(0, basePlanPrice - discountAmount);
  const isFullFreePromo = finalPrice === 0 && Boolean(appliedPromo);

  const handleApplyPromo = () => {
    const clean = promoInput.trim().toUpperCase();
    setPromoMsg('');
    if (!clean) {
      setAppliedPromo(null);
      return;
    }
    const found = promoCodes.find((p) => p.code.toUpperCase() === clean && p.active !== false);
    if (!found) {
      setAppliedPromo(null);
      setPromoMsg('Invalid or expired promo code.');
      return;
    }
    setAppliedPromo(found);
    const disc = Math.min(basePlanPrice, Number(found.discount) || 0);
    setPromoMsg(
      disc >= basePlanPrice
        ? `Promo applied! 100% FREE (₹${basePlanPrice} off).`
        : `Promo applied! You save ₹${disc}. Pay ₹${basePlanPrice - disc}.`
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!currentUser?.id) {
      setMsg('Please sign in first to subscribe.');
      return;
    }
    if (isFullFreePromo) {
      setSubmitting(true);
      setMsg('');
      try {
        await onActivateFreePromo(appliedPromo.code);
        setPromoInput('');
        setAppliedPromo(null);
        setPromoMsg('');
        setMsg('Plan activated FREE for 30 days!');
      } catch {
        setMsg('Could not activate free promo. Please try again.');
      } finally {
        setSubmitting(false);
      }
      return;
    }
    const cleanUtr = utr.trim();
    if (cleanUtr.length < 6) {
      setMsg('Please enter a valid 12-digit UTR / Reference ID.');
      return;
    }
    setSubmitting(true);
    setMsg('');
    try {
      await onSubmitUtr(cleanUtr, finalPrice, appliedPromo?.code || '');
      setUtr('');
      setPromoInput('');
      setAppliedPromo(null);
      setPromoMsg('');
      setMsg('UTR submitted! Your plan activates once Admin approves it.');
    } catch {
      setMsg('Could not submit UTR. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div onClick={onClose} className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div onClick={(e) => e.stopPropagation()} className="relative w-full max-w-md bg-[#181818] border border-zinc-800 rounded-2xl p-6 shadow-2xl space-y-5">
        <button onClick={onClose} className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-[#E50914] text-white transition">
          <X className="w-4 h-4" />
        </button>

        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#E50914]/20 text-[#E50914] text-[11px] font-bold uppercase tracking-wider">
            {offerActive && offerLabel ? offerLabel : 'Single Best Plan'}
          </span>
          <h2 className="text-2xl font-black text-white">CinePlay Monthly Pro</h2>
          <p className="text-xs text-zinc-400">Stream every Pro movie in HD for 30 days.</p>
        </div>

        <div className="rounded-2xl border border-[#E50914]/50 bg-[#E50914]/10 p-4 flex items-center justify-between">
          <div>
            <p className="text-3xl font-black text-white">
              {(offerActive || appliedPromo) && (
                <span className="text-lg line-through text-zinc-400 mr-2 font-semibold">
                  ₹{MONTHLY_PLAN_PRICE}
                </span>
              )}
              ₹{finalPrice}
              <span className="text-sm font-medium text-zinc-400"> / month</span>
            </p>
            <p className="text-[11px] text-emerald-400 font-semibold mt-0.5">
              {isFullFreePromo
                ? 'Free with Promo Code'
                : appliedPromo
                ? `Promo discount: -₹${discountAmount}`
                : offerActive && offerLabel
                ? offerLabel
                : '30 Days Full Access'}
            </p>
            {offerActive && offerValidUntil && !isFullFreePromo && (
              <p className="text-[10px] text-amber-300 font-semibold mt-0.5">
                Valid until {formatDate(new Date(`${offerValidUntil}T23:59:59`).getTime())}
              </p>
            )}
          </div>
          <div className="text-right text-xs text-zinc-300 space-y-1">
            <p className="flex items-center gap-1 justify-end"><Check className="w-3.5 h-3.5 text-emerald-400" /> All Pro Movies</p>
            <p className="flex items-center gap-1 justify-end"><Check className="w-3.5 h-3.5 text-emerald-400" /> HD Streaming</p>
          </div>
        </div>

        {subStatus === 'approved' && subDaysLeft > 0 ? (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-4 text-center space-y-1">
            <p className="text-sm font-bold text-emerald-400">Your Subscription is Active!</p>
            <p className="text-xs text-zinc-200 font-semibold">{subDaysLeft} days remaining</p>
            <p className="text-[11px] text-zinc-400">Valid until {formatDate(subExpiry)}</p>
          </div>
        ) : subStatus === 'pending' ? (
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/30 p-4 text-center space-y-1">
            <p className="text-sm font-bold text-amber-300">Pending Verification</p>
            <p className="text-xs text-zinc-300">Admin is verifying your UTR payment. It unlocks automatically after approval.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {subStatus === 'approved' && subExpiry > 0 && subDaysLeft <= 0 && (
              <div className="rounded-xl bg-red-500/15 border border-red-500/30 p-3 text-center space-y-0.5">
                <p className="text-xs font-bold text-red-400">Your plan expired on {formatDate(subExpiry)}</p>
                <p className="text-[11px] text-zinc-300">Renew below to restore full HD access.</p>
              </div>
            )}
            {/* Promo Code Input */}
            <div className="space-y-1.5">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => {
                    setPromoInput(e.target.value.toUpperCase());
                    if (!e.target.value.trim()) {
                      setAppliedPromo(null);
                      setPromoMsg('');
                    }
                  }}
                  placeholder="Have a promo code? (Optional)"
                  className="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white uppercase outline-none focus:border-amber-400"
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  className="px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white transition"
                >
                  Apply
                </button>
              </div>
              {promoMsg && (
                <p className={`text-[11px] font-semibold ${appliedPromo ? 'text-emerald-400' : 'text-red-400'}`}>
                  {promoMsg}
                </p>
              )}
            </div>

            {!isFullFreePromo ? (
              <>
                <div className="rounded-xl bg-zinc-900 border border-zinc-800 p-3.5 space-y-2.5 text-xs">
                  <p className="text-zinc-300">Pay <strong className="text-white">₹{finalPrice}</strong> to UPI ID:</p>
                  <div className="flex items-center justify-between bg-black/60 px-3 py-2 rounded-lg border border-zinc-800">
                    <span className="font-mono font-bold text-amber-400">{UPI_ID}</span>
                    <button type="button" onClick={() => navigator.clipboard?.writeText(UPI_ID)} className="text-zinc-400 hover:text-white flex items-center gap-1">
                      <Copy className="w-3.5 h-3.5" /> Copy
                    </button>
                  </div>
                  <a
                    href={`upi://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent('CinePlay')}&am=${encodeURIComponent(String(finalPrice))}&cu=INR&tn=${encodeURIComponent('CinePlay Monthly Pro')}`}
                    className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs flex items-center justify-center gap-2 transition shadow-md"
                  >
                    <LinkIcon className="w-3.5 h-3.5" /> Pay ₹{finalPrice} via Any UPI App
                  </a>
                  <div className="grid grid-cols-3 gap-2">
                    <a
                      href={`phonepe://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent('CinePlay')}&am=${encodeURIComponent(String(finalPrice))}&cu=INR&tn=${encodeURIComponent('CinePlay Monthly Pro')}`}
                      className="py-2 rounded-lg bg-purple-600/25 hover:bg-purple-600/40 border border-purple-500/40 text-purple-200 font-bold text-[11px] text-center transition"
                    >
                      PhonePe
                    </a>
                    <a
                      href={`tez://upi/pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent('CinePlay')}&am=${encodeURIComponent(String(finalPrice))}&cu=INR&tn=${encodeURIComponent('CinePlay Monthly Pro')}`}
                      className="py-2 rounded-lg bg-blue-600/25 hover:bg-blue-600/40 border border-blue-500/40 text-blue-200 font-bold text-[11px] text-center transition"
                    >
                      GPay
                    </a>
                    <a
                      href={`paytmmp://pay?pa=${encodeURIComponent(UPI_ID)}&pn=${encodeURIComponent('CinePlay')}&am=${encodeURIComponent(String(finalPrice))}&cu=INR&tn=${encodeURIComponent('CinePlay Monthly Pro')}`}
                      className="py-2 rounded-lg bg-sky-600/25 hover:bg-sky-600/40 border border-sky-500/40 text-sky-200 font-bold text-[11px] text-center transition"
                    >
                      Paytm
                    </a>
                  </div>
                  <p className="text-zinc-400">After payment, paste your 12-digit UTR / Reference ID below:</p>
                </div>
                <input
                  type="text"
                  required
                  value={utr}
                  onChange={(e) => setUtr(e.target.value)}
                  placeholder="Enter 12-digit UTR / Ref ID"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-sm text-white outline-none focus:border-[#E50914]"
                />
              </>
            ) : (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 p-3 text-xs text-emerald-300 font-semibold text-center">
                No payment required! Click below to activate your 30-day plan immediately.
              </div>
            )}

            {msg && <p className="text-xs text-emerald-400 font-medium">{msg}</p>}
            <button
              type="submit"
              disabled={submitting || !currentUser}
              className="w-full py-2.5 rounded-xl bg-[#E50914] hover:bg-red-700 disabled:opacity-60 text-white font-bold text-sm transition"
            >
              {submitting
                ? 'Please wait...'
                : !currentUser
                ? 'Sign In First to Subscribe'
                : isFullFreePromo
                ? 'Activate Free with Promo'
                : `Submit Payment UTR (₹${finalPrice})`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

// ==================== VIDEO PLAYER MODAL ====================
const VideoPlayerModal = ({ movie, initialEpisode, onClose, proxyUrl, currentUser }) => {
  const videoRef = useRef(null);
  const containerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const lastSyncRef = useRef(0);
  const [currentEp] = useState(initialEpisode || null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [videoError, setVideoError] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [activeSourceIdx] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [fitMode, setFitMode] = useState('contain');

  const cycleFitMode = () => {
    setFitMode((prev) => (prev === 'contain' ? 'cover' : prev === 'cover' ? 'fill' : 'contain'));
    handleMouseMove();
  };

  const fitModeLabel = fitMode === 'contain' ? 'Fit' : fitMode === 'cover' ? 'Fill' : 'Stretch';

  const allSources = currentEp
    ? [{ label: `S${currentEp.season}E${currentEp.number}`, quality: currentEp.quality || 'HD', url: currentEp.url }]
    : movie.sources || [];
  const activeSource = allSources[activeSourceIdx] || allSources[0];
  const rawUrl = activeSource?.url || '';
  const finalUrl =
    proxyUrl && rawUrl && !rawUrl.startsWith(proxyUrl)
      ? `${proxyUrl.replace(/\/$/, '')}/?url=${encodeURIComponent(rawUrl)}`
      : rawUrl;
  const progressKey = `cineplay_progress_${movie.id}_${
    currentEp ? `s${currentEp.season}e${currentEp.number}` : 'main'
  }`;

  const persistProgress = (timeSec, durationSec = 0, forceCloud = false) => {
    const safeTime = Number(timeSec) || 0;
    if (safeTime <= 2) return;
    try {
      localStorage.setItem(progressKey, String(safeTime));
    } catch {}
    const session = getSavedSession();
    const uid = safeText(currentUser?.id || session?.id);
    const token = safeText(session?.idToken);
    if (!uid) return;
    const now = Date.now();
    if (!forceCloud && now - lastSyncRef.current < 5000) return;
    lastSyncRef.current = now;
    fbSaveProgress(uid, token, progressKey, safeTime, durationSec);
  };

  const fmtTime = (sec) => {
    if (!sec || isNaN(sec) || sec < 0) return '0:00';
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const secs = Math.floor(sec % 60);
    if (hrs > 0) return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const remainingTime = Math.max(0, (duration || 0) - currentTime);

  const skipTime = (seconds) => {
    const v = videoRef.current;
    if (!v) return;
    const dur = isNaN(v.duration) ? Infinity : v.duration;
    v.currentTime = Math.max(0, Math.min(dur, v.currentTime + seconds));
    handleMouseMove();
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
    handleMouseMove();
  };

  const toggleMute = () => {
    const v = videoRef.current;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    if (v) v.muted = nextMuted;
    handleMouseMove();
  };

  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    setIsMuted(val === 0);
    if (videoRef.current) {
      videoRef.current.volume = val;
      videoRef.current.muted = val === 0;
    }
    handleMouseMove();
  };

  const toggleFullscreen = () => {
    const el = containerRef.current;
    const vid = videoRef.current;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      if (el?.requestFullscreen) {
        el.requestFullscreen()
          .then(() => screen.orientation?.lock?.('landscape').catch(() => {}))
          .catch(() => vid?.webkitEnterFullscreen?.());
      } else if (el?.webkitRequestFullscreen) el.webkitRequestFullscreen();
      else if (vid?.webkitEnterFullscreen) vid.webkitEnterFullscreen();
      setIsFullscreen(true);
    } else {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
      screen.orientation?.unlock?.();
      setIsFullscreen(false);
    }
    handleMouseMove();
  };

  const handleMouseMove = () => {
    setShowControls(true);
    clearTimeout(hideTimerRef.current);
    hideTimerRef.current = setTimeout(() => {
      if (isPlaying) setShowControls(false);
    }, 3000);
  };

  useEffect(() => {
    const onFsChange = () =>
      setIsFullscreen(Boolean(document.fullscreenElement || document.webkitFullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    setVideoError('');
    setIsLoading(false);

    if (videoRef.current) {
      videoRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setShowControls(true);
        });
    }

    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      clearTimeout(hideTimerRef.current);
    };
  }, [finalUrl]);

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onTouchStart={handleMouseMove}
      className="fixed inset-0 z-50 bg-black flex flex-col justify-center items-center select-none"
    >
      <div
        className={`absolute top-0 inset-x-0 z-30 flex items-center justify-between p-4 bg-gradient-to-b from-black/90 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3">
          <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <div>
            {movie.logo ? (
              <img src={movie.logo} alt={movie.title} className="h-8 sm:h-10 max-w-[180px] object-contain" />
            ) : (
              <h2 className="text-white font-semibold">{movie.title}</h2>
            )}
            <p className="text-xs text-[#E50914]">
              {activeSource?.quality || 'HD'} • {detectFormat(rawUrl)}
            </p>
          </div>
        </div>
        <button onClick={onClose} className="p-2 rounded-full bg-white/10 hover:bg-[#E50914] text-white">
          <X className="w-5 h-5" />
        </button>
      </div>

      <video
        key={finalUrl}
        ref={videoRef}
        src={finalUrl}
        autoPlay
        playsInline
        preload="metadata"
        onClick={() => handleMouseMove()}
        onPlay={() => {
          setIsPlaying(true);
          setIsLoading(false);
          setVideoError('');
        }}
        onPause={(e) => {
          setIsPlaying(false);
          setShowControls(true);
          persistProgress(e.currentTarget.currentTime, e.currentTarget.duration || 0, true);
        }}
        onLoadedMetadata={async (e) => {
          const vid = e.currentTarget;
          const dur = vid.duration || 0;
          setDuration(dur);
          let saved = 0;
          try {
            saved = parseFloat(localStorage.getItem(progressKey) || '0');
          } catch {}
          const session = getSavedSession();
          const uid = safeText(currentUser?.id || session?.id);
          const token = safeText(session?.idToken);
          if (uid) {
            const cloudTime = await fbGetProgress(uid, token, progressKey).catch(() => 0);
            if (cloudTime > saved) saved = cloudTime;
          }
          if (saved > 2 && (!dur || saved < dur - 5)) {
            vid.currentTime = saved;
            setCurrentTime(saved);
          }
        }}
        onTimeUpdate={(e) => {
          const t = e.currentTarget.currentTime || 0;
          const dur = e.currentTarget.duration || 0;
          setCurrentTime(t);
          persistProgress(t, dur, false);
        }}
        onEnded={() => {
          try { localStorage.removeItem(progressKey); } catch {}
          const session = getSavedSession();
          const uid = safeText(currentUser?.id || session?.id);
          const token = safeText(session?.idToken);
          if (uid) fbSaveProgress(uid, token, progressKey, 0, duration || 0);
        }}
        onError={() => setVideoError('Unable to play this video right now.')}
        className={`w-full h-full cursor-pointer ${
          fitMode === 'cover' ? 'object-cover' : fitMode === 'fill' ? 'object-fill' : 'object-contain'
        }`}
      />

      {isLoading && !videoError && (
        <div className="absolute inset-0 z-10 flex items-center justify-center pointer-events-none">
          <Loader2 className="w-10 h-10 text-[#E50914] animate-spin" />
        </div>
      )}

      {videoError && (
        <div className="absolute top-20 z-30 max-w-md mx-4 p-4 rounded-xl bg-red-950/90 border border-red-700 text-xs text-red-100 text-center">
          <p>{videoError}</p>
        </div>
      )}

      {/* Netflix-style "You're watching..." Pause Overlay */}
      {!isPlaying && !isLoading && !videoError && (
        <div
          onClick={togglePlay}
          className="absolute inset-0 z-10 bg-black/55 backdrop-blur-[2px] flex flex-col justify-center px-6 sm:px-14 pb-24 cursor-pointer"
        >
          <div className="max-w-xl space-y-3 pointer-events-none">
            <p className="text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-zinc-300">
              You're watching
            </p>
            {movie.logo ? (
              <img
                src={movie.logo}
                alt={movie.title}
                className="max-h-16 sm:max-h-24 max-w-[260px] sm:max-w-[360px] object-contain drop-shadow-2xl"
              />
            ) : (
              <h2 className="text-3xl sm:text-5xl font-black text-white leading-tight drop-shadow-2xl">
                {movie.title}
              </h2>
            )}
            <p className="text-xs sm:text-sm text-zinc-300 flex items-center gap-2 font-medium">
              <span>{movie.year}</span>
              <span>•</span>
              <span>{movie.language}</span>
              <span>•</span>
              <span>{movie.genre}</span>
              <span>•</span>
              <span className="text-amber-400 font-bold">★ {movie.rating || 8.0}</span>
            </p>
            {movie.description && (
              <p className="text-xs sm:text-sm text-zinc-200/90 line-clamp-3 leading-relaxed">
                {movie.description}
              </p>
            )}
          </div>
          <p className="mt-6 text-xs text-zinc-400 font-medium">
            Tap anywhere or press Play to resume
          </p>
        </div>
      )}

      <div
        className={`absolute inset-0 z-20 flex items-center justify-center gap-8 sm:gap-16 pointer-events-none transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <button
          onClick={(e) => { e.stopPropagation(); skipTime(-10); }}
          className="pointer-events-auto flex flex-col items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black/55 hover:bg-black/80 text-white backdrop-blur-sm border border-white/20 transition transform hover:scale-110 active:scale-95 shadow-2xl"
        >
          <RotateCcw className="w-6 h-6 sm:w-7 sm:h-7" />
          <span className="text-[10px] font-bold leading-none mt-0.5">-10s</span>
        </button>

        <button
          onClick={(e) => { e.stopPropagation(); togglePlay(); }}
          className="pointer-events-auto flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#E50914]/90 hover:bg-[#E50914] text-white transition transform hover:scale-110 active:scale-95 shadow-2xl"
        >
          {isPlaying ? <Pause className="w-8 h-8 sm:w-9 sm:h-9 fill-current" /> : <Play className="w-8 h-8 sm:w-9 sm:h-9 fill-current ml-1" />}
        </button>

        <button
          onClick={(e) => { e.stopPropagation(); skipTime(10); }}
          className="pointer-events-auto flex flex-col items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-black/55 hover:bg-black/80 text-white backdrop-blur-sm border border-white/20 transition transform hover:scale-110 active:scale-95 shadow-2xl"
        >
          <RotateCw className="w-6 h-6 sm:w-7 sm:h-7" />
          <span className="text-[10px] font-bold leading-none mt-0.5">+10s</span>
        </button>
      </div>

      <div
        className={`absolute bottom-0 inset-x-0 z-30 px-4 sm:px-6 pb-4 pt-12 bg-gradient-to-t from-black/95 via-black/75 to-transparent transition-opacity duration-300 ${
          showControls ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        <div className="flex items-center gap-3 mb-3">
          <span className="text-xs text-zinc-300 font-mono shrink-0">{fmtTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={currentTime}
            onChange={(e) => {
              const val = parseFloat(e.target.value);
              if (videoRef.current) videoRef.current.currentTime = val;
              setCurrentTime(val);
            }}
            className="flex-1 h-1.5 accent-[#E50914] bg-zinc-700 rounded-lg cursor-pointer"
          />
          <span className="text-xs text-white font-mono font-semibold shrink-0">-{fmtTime(remainingTime)}</span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button onClick={togglePlay} className="p-1.5 rounded-lg text-white hover:bg-white/10 transition shrink-0">
              {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
            </button>
            <button onClick={toggleMute} className="p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition">
              {isMuted || volume === 0 ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              className="w-16 sm:w-20 h-1 accent-[#E50914] bg-zinc-700 rounded-lg cursor-pointer hidden sm:block"
            />
            <span className="text-[11px] sm:text-xs text-zinc-300 font-mono truncate">
              {fmtTime(currentTime)} / {fmtTime(duration)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              onClick={cycleFitMode}
              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition shrink-0"
              title="Video Fit Mode"
            >
              {fitModeLabel}
            </button>
            <button
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg text-zinc-200 hover:text-white hover:bg-white/10 transition shrink-0"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize className="w-5 h-5" /> : <Maximize className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// ==================== MOVIE DETAILS MODAL ====================
const MovieDetailsModal = ({
  movie,
  allMovies = [],
  onSelectMovie,
  onClose,
  onPlay,
  isSubscribed = false,
  subStatus = 'none',
  activePlanPrice = MONTHLY_PLAN_PRICE,
  onOpenSubscribe
}) => {
  const previewRef = useRef(null);
  const startOffsetRef = useRef(0);
  const [isPreviewReady, setIsPreviewReady] = useState(false);
  const [previewEnded, setPreviewEnded] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const isFreeMovie = Boolean(movie.isFree);
  const isSubLocked = !isFreeMovie && !isSubscribed;

  const firstEp = movie?.seasons?.[0]?.episodes?.[0]
    ? { ...movie.seasons[0].episodes[0], season: movie.seasons[0].number }
    : null;
  const progressKey = `cineplay_progress_${movie.id}_${
    firstEp ? `s${firstEp.season}e${firstEp.number}` : 'main'
  }`;
  const savedProgress = (() => {
    try {
      return parseFloat(localStorage.getItem(progressKey) || '0');
    } catch {
      return 0;
    }
  })();
  const hasResume = savedProgress > 2;

  const previewUrl =
    movie?.sources?.[0]?.url ||
    movie?.seasons?.[0]?.episodes?.[0]?.url ||
    '';

  const recommendations = useMemo(() => {
    const others = (allMovies || []).filter((m) => m.id !== movie.id && m.enabled !== false);
    return others
      .sort((a, b) => {
        const scoreA = (a.genre === movie.genre ? 2 : 0) + (a.language === movie.language ? 1 : 0);
        const scoreB = (b.genre === movie.genre ? 2 : 0) + (b.language === movie.language ? 1 : 0);
        return scoreB - scoreA || (b.rating || 0) - (a.rating || 0);
      })
      .slice(0, 6);
  }, [allMovies, movie.id, movie.genre, movie.language]);

  const handleLoadedMetadata = (e) => {
    const vid = e.currentTarget;
    const dur = vid.duration || 0;
    if (dur > 90) {
      const minStart = dur * 0.1;
      const maxStart = Math.max(minStart + 10, dur * 0.7 - 60);
      const randomStart = minStart + Math.random() * (maxStart - minStart);
      startOffsetRef.current = randomStart;
      vid.currentTime = randomStart;
    } else {
      startOffsetRef.current = 0;
    }
    vid.muted = isMuted;
    vid.play().catch(() => {
      setIsMuted(true);
      vid.muted = true;
      vid.play().catch(() => {});
    });
  };

  const handleTimeUpdate = (e) => {
    const vid = e.currentTarget;
    if (vid.currentTime - startOffsetRef.current >= 60) {
      vid.pause();
      setPreviewEnded(true);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-4xl bg-[#181818] border border-zinc-800 rounded-2xl overflow-hidden shadow-2xl my-auto"
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 z-20 p-2 rounded-full bg-black/70 hover:bg-[#E50914] text-white transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="relative h-56 sm:h-80 bg-black overflow-hidden">
          <img src={movie.backdrop || movie.poster} alt={movie.title} className="w-full h-full object-cover" />
          {previewUrl && !previewEnded && (
            <video
              ref={previewRef}
              src={previewUrl}
              muted={isMuted}
              playsInline
              preload="metadata"
              onLoadedMetadata={handleLoadedMetadata}
              onPlaying={() => setIsPreviewReady(true)}
              onTimeUpdate={handleTimeUpdate}
              onError={() => setPreviewEnded(true)}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
                isPreviewReady ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#181818] via-[#181818]/40 to-transparent pointer-events-none" />
          {previewUrl && isPreviewReady && !previewEnded && (
            <button
              onClick={() => {
                const next = !isMuted;
                setIsMuted(next);
                if (previewRef.current) {
                  previewRef.current.muted = next;
                  if (!next) previewRef.current.volume = 1;
                }
              }}
              className="absolute bottom-5 right-5 z-20 p-2 rounded-full bg-black/60 hover:bg-black/85 border border-white/25 text-white transition"
              title={isMuted ? 'Unmute Preview' : 'Mute Preview'}
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          )}
          <div className="absolute bottom-5 left-5 right-16 flex flex-col sm:flex-row sm:items-end justify-between gap-4 z-10">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs mb-2">
                {movie.upcoming && (
                  <span className="px-2 py-0.5 rounded bg-amber-400 text-black font-bold">
                    {movie.releaseDate ? `Releasing ${movie.releaseDate}` : 'Coming Soon'}
                  </span>
                )}
                {isFreeMovie && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/25 border border-emerald-500/40 text-emerald-300 font-bold">
                    FREE
                  </span>
                )}
                {!isFreeMovie && (
                  <span className="px-2 py-0.5 rounded bg-[#E50914]/25 border border-[#E50914]/40 text-red-300 font-bold">
                    PRO
                  </span>
                )}
                <span className="text-emerald-400 font-bold">{Math.round((movie.rating || 8) * 10)}% Match</span>
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.year}</span>
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.language}</span>
                <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-200">{movie.genre}</span>
                <span className="px-2 py-0.5 rounded bg-[#E50914] text-white font-semibold">{movie.type}</span>
              </div>
              {movie.logo ? (
                <img
                  src={movie.logo}
                  alt={movie.title}
                  className="max-h-20 sm:max-h-24 max-w-[260px] object-contain drop-shadow-2xl"
                />
              ) : (
                <h2 className="text-2xl sm:text-4xl font-black text-white">{movie.title}</h2>
              )}
            </div>
            {(movie.sources?.length > 0 || movie.seasons?.[0]?.episodes?.[0]) && (
              isSubLocked ? (
                <button
                  onClick={() => onOpenSubscribe && onOpenSubscribe()}
                  className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded bg-gradient-to-r from-[#E50914] to-amber-500 hover:opacity-95 text-white font-bold transition shadow-lg shrink-0"
                >
                  {subStatus === 'pending' ? 'Subscription Pending' : `Subscribe ₹${activePlanPrice}/mo`}
                </button>
              ) : (
                <button
                  onClick={() => onPlay(movie, firstEp)}
                  className="inline-flex items-center justify-center gap-2 px-7 py-2.5 rounded bg-white hover:bg-white/85 text-black font-bold transition shadow-lg shrink-0"
                >
                  <Play className="w-5 h-5 fill-current" /> {hasResume ? 'Resume' : isFreeMovie ? 'Watch Free' : 'Play'}
                </button>
              )
            )}
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <p className="text-zinc-200 text-sm sm:text-base leading-relaxed">{movie.description}</p>
          {movie.cast && (
            <p className="text-xs sm:text-sm text-zinc-400">
              <span className="text-zinc-200 font-semibold">Cast:</span> {movie.cast}
            </p>
          )}

          {recommendations.length > 0 && (
            <div className="space-y-3 pt-4 border-t border-zinc-800">
              <h3 className="text-white font-bold text-base sm:text-lg">More Like This</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {recommendations.map((rec) => (
                  <button
                    key={rec.id}
                    onClick={() => onSelectMovie && onSelectMovie(rec)}
                    className="group text-left rounded-xl overflow-hidden bg-zinc-900 border border-zinc-800 hover:border-white/30 transition"
                  >
                    <div className="relative aspect-video bg-black overflow-hidden">
                      <img
                        src={rec.backdrop || rec.poster}
                        alt={rec.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                      <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-amber-300">
                        ★ {rec.rating || 8.0}
                      </span>
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <p className="text-xs sm:text-sm font-semibold text-white truncate group-hover:text-[#E50914] transition">
                        {rec.title}
                      </p>
                      <p className="text-[11px] text-zinc-400">
                        {rec.year} • {rec.language} • {rec.genre}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// ==================== MOVIE CARD & ROW ====================
const MovieCard = ({ movie, idx, ranked, onSelect, defaultRecentLabel = 'Recently Added' }) => {
  const [showPreview, setShowPreview] = useState(false);
  const [isReady, setIsReady] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [popupRect, setPopupRect] = useState(null);
  const cardRef = useRef(null);
  const hoverTimerRef = useRef(null);
  const closeTimerRef = useRef(null);
  const videoRef = useRef(null);
  const startOffsetRef = useRef(0);

  const previewUrl =
    movie?.sources?.[0]?.url ||
    movie?.seasons?.[0]?.episodes?.[0]?.url ||
    '';

  const recentBadgeLabel = movie?.recentlyAdded
    ? safeText(movie.recentlyAddedText).trim() || safeText(defaultRecentLabel).trim() || 'Recently Added'
    : '';

  const computePopupRect = () => {
    if (typeof window === 'undefined' || !cardRef.current) return null;
    const rect = cardRef.current.getBoundingClientRect();
    const margin = 16;
    const headerSafeTop = 76;
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;

    const popupW = Math.min(420, Math.max(260, rect.width * 1.55));
    let left = rect.left + rect.width / 2 - popupW / 2;
    left = Math.max(margin, Math.min(viewportW - popupW - margin, left));

    const estimatedH = Math.round(popupW * (9 / 16) + 96);
    const maxHeight = Math.max(200, viewportH - headerSafeTop - margin);
    const effectiveH = Math.min(estimatedH, maxHeight);

    let top = rect.top + rect.height / 2 - effectiveH / 2;
    top = Math.max(headerSafeTop, Math.min(viewportH - effectiveH - margin, top));

    return { left, top, width: popupW, maxHeight };
  };

  const openPopup = () => {
    clearTimeout(closeTimerRef.current);
    setPopupRect(computePopupRect());
    setShowPreview(true);
  };

  const closePopup = () => {
    clearTimeout(hoverTimerRef.current);
    clearTimeout(closeTimerRef.current);
    setShowPreview(false);
    setIsReady(false);
    if (videoRef.current) videoRef.current.pause();
  };

  const handleMouseEnter = () => {
    if (!previewUrl) return;
    clearTimeout(closeTimerRef.current);
    clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = setTimeout(() => {
      openPopup();
    }, 550);
  };

  const handleMouseLeave = () => {
    clearTimeout(hoverTimerRef.current);
    clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      closePopup();
    }, 140);
  };

  useEffect(() => {
    if (!showPreview) return;
    const updatePosition = () => setPopupRect(computePopupRect());
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [showPreview]);

  useEffect(() => {
    return () => {
      clearTimeout(hoverTimerRef.current);
      clearTimeout(closeTimerRef.current);
    };
  }, []);

  const handleLoadedMetadata = (e) => {
    const vid = e.currentTarget;
    const dur = vid.duration || 0;
    if (dur > 90) {
      const minStart = dur * 0.1;
      const maxStart = Math.max(minStart + 10, dur * 0.7 - 60);
      const randomStart = minStart + Math.random() * (maxStart - minStart);
      startOffsetRef.current = randomStart;
      vid.currentTime = randomStart;
    } else {
      startOffsetRef.current = 0;
    }
    vid.muted = isMuted;
    vid.play().catch(() => {
      setIsMuted(true);
      vid.muted = true;
      vid.play().catch(() => {});
    });
  };

  const handleTimeUpdate = (e) => {
    const vid = e.currentTarget;
    if (vid.currentTime - startOffsetRef.current >= 60) {
      vid.pause();
      closePopup();
    }
  };

  const num = String(idx + 1).padStart(2, '0');

  return (
    <React.Fragment>
      <div
        ref={cardRef}
        role="button"
        tabIndex={0}
        onClick={() => {
          closePopup();
          onSelect(movie);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            closePopup();
            onSelect(movie);
          }
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        className={`group relative shrink-0 text-left focus:outline-none cursor-pointer transition-transform duration-300 ease-out ${
          ranked ? 'flex items-end w-52 sm:w-64' : 'w-44 sm:w-56 md:w-60'
        }`}
      >
        {ranked && (
          <span
            className="text-6xl sm:text-7xl font-black leading-none select-none -mr-3 z-10 text-[#0a0a0c]"
            style={{ WebkitTextStroke: '2px rgba(255,255,255,0.45)' }}
          >
            {idx + 1}
          </span>
        )}
        <div className="w-full rounded-xl overflow-hidden space-y-2">
          <div className="relative aspect-video overflow-hidden bg-zinc-900 rounded-xl border border-white/5 group-hover:border-white/25 shadow-lg transition-all duration-300">
            <img src={movie.backdrop || movie.poster} alt={movie.title} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-transparent to-black/20 pointer-events-none" />
            <div className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-black/75 backdrop-blur text-[10px] font-bold text-zinc-200 font-mono">
              {num}
            </div>
            {recentBadgeLabel && (
              <div className="absolute top-0 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-b-md bg-[#E50914] text-white text-[10px] font-extrabold tracking-wide shadow-[0_4px_12px_rgba(229,9,20,0.65)] pointer-events-none whitespace-nowrap">
                {recentBadgeLabel}
              </div>
            )}
          </div>
          <div className="px-0.5 space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-white text-xs sm:text-sm font-semibold truncate group-hover:text-[#E50914] transition">
                {movie.title}
              </p>
              {movie.isFree ? (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 bg-emerald-500/20 text-emerald-300">
                  FREE
                </span>
              ) : (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded shrink-0 bg-[#E50914]/20 text-[#ff6b72]">
                  PRO
                </span>
              )}
            </div>
            <p className="text-[11px] text-zinc-400 flex items-center gap-1.5">
              <span className="text-amber-400 font-semibold">★ {movie.rating || 8.0}</span>
              <span>·</span>
              <span>{movie.year}</span>
              <span>·</span>
              <span>{movie.type === 'Web Series' ? 'Show' : 'Movie'}</span>
            </p>
          </div>
        </div>
      </div>

      {showPreview && popupRect && (
        <div
          onMouseEnter={() => clearTimeout(closeTimerRef.current)}
          onMouseLeave={handleMouseLeave}
          onClick={() => {
            closePopup();
            onSelect(movie);
          }}
          style={{
            position: 'fixed',
            left: `${popupRect.left}px`,
            top: `${popupRect.top}px`,
            width: `${popupRect.width}px`,
            maxHeight: `${popupRect.maxHeight}px`
          }}
          className="z-[60] rounded-2xl overflow-hidden bg-[#181818] border border-white/25 shadow-[0_28px_70px_rgba(0,0,0,0.96)] ring-1 ring-white/10 cursor-pointer transition-all duration-200 ease-out flex flex-col"
        >
          <div className="relative aspect-video bg-black overflow-hidden shrink-0">
            <img src={movie.backdrop || movie.poster} alt={movie.title} className="w-full h-full object-cover" />
            {previewUrl && (
              <video
                ref={videoRef}
                src={previewUrl}
                muted={isMuted}
                playsInline
                preload="metadata"
                onLoadedMetadata={handleLoadedMetadata}
                onPlaying={() => setIsReady(true)}
                onTimeUpdate={handleTimeUpdate}
                onError={() => closePopup()}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
                  isReady ? 'opacity-100' : 'opacity-0'
                }`}
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#181818] via-transparent to-black/25 pointer-events-none" />
            <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/75 backdrop-blur text-[10px] font-bold text-zinc-200 font-mono">
              {num}
            </div>
            {recentBadgeLabel && (
              <div className="absolute top-0 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-b-md bg-[#E50914] text-white text-[10px] font-extrabold tracking-wide shadow-[0_4px_14px_rgba(229,9,20,0.75)] pointer-events-none whitespace-nowrap">
                {recentBadgeLabel}
              </div>
            )}
            {movie.logo && (
              <img
                src={movie.logo}
                alt={movie.title}
                className="absolute bottom-2.5 left-3 z-10 max-h-11 max-w-[65%] object-contain drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] pointer-events-none"
              />
            )}
            {movie.recentlyAdded && (
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 px-2.5 py-0.5 rounded bg-[#E50914] text-white text-[10px] font-black uppercase tracking-wider shadow-lg pointer-events-none whitespace-nowrap">
                {movie.recentlyAddedLabel || 'Recently Added'}
              </div>
            )}
            {isReady && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !isMuted;
                  setIsMuted(next);
                  if (videoRef.current) {
                    videoRef.current.muted = next;
                    if (!next) videoRef.current.volume = 1;
                  }
                }}
                className="absolute bottom-2.5 right-2.5 z-20 p-1.5 rounded-full bg-black/70 hover:bg-black/90 border border-white/30 text-white transition"
                title={isMuted ? 'Unmute Preview' : 'Mute Preview'}
              >
                {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
          <div className="p-3.5 space-y-2 overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <p className="text-white text-sm font-bold truncate">{movie.title}</p>
              {movie.isFree ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded shrink-0 bg-emerald-500/20 text-emerald-300">
                  FREE
                </span>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded shrink-0 bg-[#E50914]/20 text-[#ff6b72]">
                  PRO
                </span>
              )}
            </div>
            <p className="text-xs text-zinc-400 flex items-center gap-1.5">
              <span className="text-amber-400 font-semibold">★ {movie.rating || 8.0}</span>
              <span>·</span>
              <span>{movie.year}</span>
              <span>·</span>
              <span>{movie.language}</span>
              <span>·</span>
              <span>{movie.genre}</span>
            </p>
            {movie.description && (
              <p className="text-[11px] text-zinc-300 line-clamp-2 leading-relaxed">
                {movie.description}
              </p>
            )}
          </div>
        </div>
      )}
    </React.Fragment>
  );
};

const MovieRow = ({ title, movies, onSelect, iconType, ranked = false, defaultRecentLabel = 'Recently Added' }) => {
  if (!movies.length) return null;
  return (
    <section className="space-y-2 group/row relative hover:z-30">
      <h2 className="text-base sm:text-xl font-bold text-white tracking-tight flex items-center gap-2 px-1">
        {iconType === 'trending' && <TrendingUp className="w-4 h-4 text-[#E50914]" />}
        {iconType === 'calendar' && <Calendar className="w-4 h-4 text-[#E50914]" />}
        {iconType === 'tv' && <Tv className="w-4 h-4 text-[#E50914]" />}
        {title}
      </h2>
      <div className="flex gap-3 sm:gap-4 overflow-x-auto py-3 px-1 scrollbar-thin">
        {movies.map((m, idx) => (
          <MovieCard
            key={m.id}
            movie={m}
            idx={idx}
            ranked={ranked}
            onSelect={onSelect}
            defaultRecentLabel={defaultRecentLabel}
          />
        ))}
      </div>
    </section>
  );
};

// ==================== MAIN APP ====================
export default function App() {
  const [movies, setMovies] = useState(() => {
    try {
      const saved = localStorage.getItem('cineplay_movies');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      return [];
    } catch {
      return [];
    }
  });
  const [proxyUrl, setProxyUrl] = useState(() => {
    try {
      return localStorage.getItem('cineplay_proxy') || '';
    } catch {
      return '';
    }
  });
  const [offerEnabled, setOfferEnabled] = useState(false);
  const [offerPrice, setOfferPrice] = useState('49');
  const [offerComment, setOfferComment] = useState('Sankranthi Special Offer');
  const [offerValidUntil, setOfferValidUntil] = useState('');
  const [bannerEnabled, setBannerEnabled] = useState(false);
  const [bannerText, setBannerText] = useState('');
  const [imageBannerEnabled, setImageBannerEnabled] = useState(false);
  const [imageBannerUrl, setImageBannerUrl] = useState('');
  const [imageBannerLink, setImageBannerLink] = useState('');
  const [recentBadgeDefault, setRecentBadgeDefault] = useState('Recently Added');
  const [chatEnabled, setChatEnabled] = useState(true);
  const [chatOpen, setChatOpen] = useState(false);
  const [userChatInput, setUserChatInput] = useState('');
  const [userChatMessages, setUserChatMessages] = useState([]);
  const [adminChatThreads, setAdminChatThreads] = useState([]);
  const [selectedChatUid, setSelectedChatUid] = useState('');
  const [adminChatMessages, setAdminChatMessages] = useState([]);
  const [adminChatInput, setAdminChatInput] = useState('');
  const [saveSettingsMsg, setSaveSettingsMsg] = useState('');
  const [movieSaveMsg, setMovieSaveMsg] = useState('');
  const [view, setView] = useState('home');
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminTab, setAdminTab] = useState('movies');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [copiedMsg, setCopiedMsg] = useState('');
  const [selectedMovie, setSelectedMovie] = useState(null);
  const [playingData, setPlayingData] = useState(null);
  const [fbUser, setFbUser] = useState(() => getSavedSession());
  const [currentUser, setCurrentUser] = useState(() => {
    const s = getSavedSession();
    return s
      ? {
          id: safeText(s.id),
          name: safeText(s.name),
          email: safeText(s.email),
          gender: safeText(s.gender),
          dob: safeText(s.dob),
          avatar: safeText(s.avatar)
        }
      : null;
  });
  const [avatarSaveMsg, setAvatarSaveMsg] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordMsg, setPasswordMsg] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [testUnlocked, setTestUnlocked] = useState(false);
  const [showTestPinModal, setShowTestPinModal] = useState(false);
  const [testPinInput, setTestPinInput] = useState('');
  const [testPinError, setTestPinError] = useState('');
  const [subRequests, setSubRequests] = useState([]);
  const [loadingSubRequests, setLoadingSubRequests] = useState(false);
  const [editSubDaysMap, setEditSubDaysMap] = useState({});
  const [manualSubEmail, setManualSubEmail] = useState('');
  const [manualSubDays, setManualSubDays] = useState('30');
  const [manualSubNote, setManualSubNote] = useState('');
  const [manualSubMsg, setManualSubMsg] = useState('');
  const [manualSubLoading, setManualSubLoading] = useState(false);
  const [promoCodes, setPromoCodes] = useState([]);
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoDiscount, setNewPromoDiscount] = useState('50');
  const [promoSaveMsg, setPromoSaveMsg] = useState('');
  const [showSubModal, setShowSubModal] = useState(false);
  const [subStatus, setSubStatus] = useState('none');
  const [subExpiry, setSubExpiry] = useState(0);
  const subDaysLeft = getSubRemainingDays(subExpiry);
  const isSubscribed = subStatus === 'approved' && subDaysLeft > 0;
  const isOfferExpired =
    Boolean(offerValidUntil) && Date.now() > new Date(`${offerValidUntil}T23:59:59`).getTime();
  const isOfferLive =
    offerEnabled &&
    !isOfferExpired &&
    Number(offerPrice) > 0 &&
    Number(offerPrice) < MONTHLY_PLAN_PRICE;
  const activePlanPrice = isOfferLive ? Number(offerPrice) : MONTHLY_PLAN_PRICE;
  const canBrowseHome = Boolean(currentUser) || testUnlocked;

  const pendingSubCount = subRequests.filter((r) => r.status === 'pending').length;

  useEffect(() => {
    if (!fbUser?.id) return;
    let cancelled = false;
    const uid = safeText(fbUser.id);
    const token = safeText(fbUser.idToken);
    if (!uid) return;

    fbListProgress(uid, token)
      .then((rows) => {
        if (cancelled) return;
        rows.forEach(({ key, time }) => {
          if (key && time > 2) {
            try {
              const existing = parseFloat(localStorage.getItem(key) || '0');
              if (time > existing) localStorage.setItem(key, String(time));
            } catch {}
          }
        });
      })
      .catch((err) => console.error('Progress sync error:', err));

    const syncProfile = async () => {
      try {
        const subDoc = await fbGetFirestoreDoc(
          `artifacts/${appId}/users/${uid}/subscription/info`,
          token
        );
        if (!cancelled && subDoc) {
          setSubStatus(safeText(subDoc.status) || 'none');
          setSubExpiry(Number(subDoc.expiry || 0));
        }
        const remote = await fbGetFirestoreDoc(
          `artifacts/${appId}/users/${uid}/profile/info`,
          token
        );
        if (cancelled || !remote) return;
        const nextUser = {
          id: uid,
          name: safeText(remote.name) || safeText(fbUser.name) || safeText(fbUser.email).split('@')[0],
          email: safeText(remote.email) || safeText(fbUser.email),
          gender: safeText(remote.gender),
          dob: safeText(remote.dob),
          avatar: safeText(remote.avatar)
        };
        setCurrentUser((prev) => {
          if (
            prev &&
            prev.id === nextUser.id &&
            prev.name === nextUser.name &&
            prev.email === nextUser.email &&
            prev.gender === nextUser.gender &&
            prev.dob === nextUser.dob &&
            prev.avatar === nextUser.avatar
          ) {
            return prev;
          }
          return nextUser;
        });
        saveSession({ ...fbUser, ...nextUser });
        if (nextUser.email) {
          fbSetFirestoreDoc(
            `artifacts/${appId}/public/data/user_directory/${encodeURIComponent(nextUser.email.toLowerCase())}`,
            { uid: nextUser.id, name: nextUser.name, email: nextUser.email.toLowerCase(), updatedAt: Date.now() },
            token
          ).catch(() => {});
        }
      } catch {}
    };

    syncProfile();
    const interval = setInterval(syncProfile, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [fbUser]);

  const handleLogout = async () => {
    saveSession(null);
    setFbUser(null);
    setCurrentUser(null);
    setSubStatus('none');
    setSubExpiry(0);
    setShowProfileMenu(false);
    if (view === 'profile') setView('home');
  };

  const handleAvatarUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file || !currentUser?.id) return;
    setAvatarSaveMsg('Updating...');
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const canvas = document.createElement('canvas');
        const maxSize = 200;
        let w = img.width;
        let h = img.height;
        if (w > h) {
          if (w > maxSize) { h = Math.round((h * maxSize) / w); w = maxSize; }
        } else {
          if (h > maxSize) { w = Math.round((w * maxSize) / h); h = maxSize; }
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', 0.72);
        const updatedUser = { ...currentUser, avatar: compressed };
        setCurrentUser(updatedUser);
        const session = getSavedSession();
        saveSession({ ...session, ...updatedUser });
        const ok = await fbSetFirestoreDoc(
          `artifacts/${appId}/users/${currentUser.id}/profile/info`,
          { ...updatedUser, updatedAt: Date.now() },
          safeText(session?.idToken)
        );
        setAvatarSaveMsg(ok ? 'Photo updated!' : 'Could not save photo.');
        setTimeout(() => setAvatarSaveMsg(''), 3000);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordMsg('');
    setPasswordError('');
    if (!newPassword.trim() || newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match.');
      return;
    }
    const session = getSavedSession();
    const idToken = safeText(session?.idToken);
    if (!idToken) {
      setPasswordError('Please sign in again to change your password.');
      return;
    }
    setUpdatingPassword(true);
    try {
      const data = await fbAuthRequest('accounts:update', {
        idToken,
        password: newPassword,
        returnSecureToken: true
      });
      if (data?.idToken) {
        const nextSession = {
          ...session,
          idToken: data.idToken,
          refreshToken: data.refreshToken || session.refreshToken
        };
        saveSession(nextSession);
        setFbUser(nextSession);
      }
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMsg('Password updated successfully!');
      setTimeout(() => setPasswordMsg(''), 3500);
    } catch (err) {
      const msg = String(err?.message || '');
      if (msg.includes('CREDENTIAL_TOO_OLD_LOGIN_AGAIN') || msg.includes('INVALID_ID_TOKEN') || msg.includes('TOKEN_EXPIRED')) {
        setPasswordError('Session expired. Please sign out and sign in again to change your password.');
      } else {
        setPasswordError(msg || 'Failed to update password.');
      }
    } finally {
      setUpdatingPassword(false);
    }
  };

  const heroSectionRef = useRef(null);
  const heroVideoRef = useRef(null);
  const heroStartOffsetRef = useRef(0);
  const [heroPreviewReady, setHeroPreviewReady] = useState(false);
  const [heroPreviewEnded, setHeroPreviewEnded] = useState(false);
  const [heroMuted, setHeroMuted] = useState(true);
  const [heroInView, setHeroInView] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterLang, setFilterLang] = useState('All');
  const [filterGenre, setFilterGenre] = useState('All');
  const [filterYear, setFilterYear] = useState('All');
  const [sortBy, setSortBy] = useState('latest');

  const emptyForm = {
    id: '',
    title: '',
    type: 'Movie',
    description: '',
    poster: '',
    backdrop: '',
    logo: '',
    trailerUrl: '',
    year: 2025,
    language: 'Telugu',
    genre: 'Action',
    rating: 8.0,
    cast: '',
    featured: false,
    trending: false,
    upcoming: false,
    releaseDate: '',
    isRentOnly: false,
    isFree: false,
    recentlyAdded: false,
    recentlyAddedText: '',
    rentPrice: 49,
    rentHours: 48,
    enabled: true,
    sources: [{ label: 'Direct HD', quality: '1080p', url: '' }],
    subtitles: [],
    seasons: []
  };
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem('cineplay_movies', JSON.stringify(movies));
    } catch {}
  }, [movies]);

  useEffect(() => {
    let cancelled = false;
    const syncCatalog = async () => {
      const session = getSavedSession();
      const token = safeText(session?.idToken);
      const remoteList = await fbListMoviesCatalog(token).catch(() => null);
      if (cancelled || !Array.isArray(remoteList) || remoteList.length === 0) return;
      remoteList.sort((a, b) => {
        const orderA = Number(a.sortOrder ?? 9999);
        const orderB = Number(b.sortOrder ?? 9999);
        if (orderA !== orderB) return orderA - orderB;
        return (b.updatedAt || 0) - (a.updatedAt || 0);
      });
      setMovies((prev) => {
        if (JSON.stringify(prev) === JSON.stringify(remoteList)) return prev;
        return remoteList;
      });
      setSelectedMovie((curr) => {
        if (!curr) return null;
        const fresh = remoteList.find((m) => m.id === curr.id);
        return fresh ? fresh : curr;
      });
    };

    const syncAdminSettings = async () => {
      const session = getSavedSession();
      const token = safeText(session?.idToken);
      const doc = await fbGetFirestoreDoc(`artifacts/${appId}/public/data/settings/admin`, token).catch(() => null);
      if (!cancelled && doc) {
        if (typeof doc.proxyUrl === 'string') {
          setProxyUrl(doc.proxyUrl);
          try {
            localStorage.setItem('cineplay_proxy', doc.proxyUrl);
          } catch {}
        }
        if (typeof doc.offerEnabled === 'boolean') setOfferEnabled(doc.offerEnabled);
        if (doc.offerPrice !== undefined) setOfferPrice(String(doc.offerPrice));
        if (typeof doc.offerComment === 'string') setOfferComment(doc.offerComment);
        if (typeof doc.offerValidUntil === 'string') setOfferValidUntil(doc.offerValidUntil);
        if (typeof doc.bannerEnabled === 'boolean') setBannerEnabled(doc.bannerEnabled);
        if (typeof doc.bannerText === 'string') setBannerText(doc.bannerText);
        if (typeof doc.imageBannerEnabled === 'boolean') setImageBannerEnabled(doc.imageBannerEnabled);
        if (typeof doc.imageBannerUrl === 'string') setImageBannerUrl(doc.imageBannerUrl);
        if (typeof doc.imageBannerLink === 'string') setImageBannerLink(doc.imageBannerLink);
        if (typeof doc.recentBadgeDefault === 'string' && doc.recentBadgeDefault.trim()) {
          setRecentBadgeDefault(doc.recentBadgeDefault.trim());
        }
        if (typeof doc.chatEnabled === 'boolean') setChatEnabled(doc.chatEnabled);
      }
      const promos = await fbListPromoCodes(token).catch(() => []);
      if (!cancelled && Array.isArray(promos)) {
        setPromoCodes(promos);
      }
    };

    syncCatalog();
    syncAdminSettings();
    const interval = setInterval(() => {
      syncCatalog();
      syncAdminSettings();
    }, 5000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [fbUser?.id]);

  useEffect(() => {
    try {
      localStorage.setItem('cineplay_proxy', proxyUrl);
    } catch {}
  }, [proxyUrl]);

  useEffect(() => {
    document.title = 'CinePlay — Stream Movies & Shows';
    const checkHash = () => {
      if (window.location.hash === '#admin') {
        setView('admin');
      } else if (window.location.hash === '#test') {
        setView('home');
        setTestPinInput('');
        setTestPinError('');
        setShowTestPinModal(true);
      }
    };
    checkHash();
    window.addEventListener('hashchange', checkHash);
    return () => window.removeEventListener('hashchange', checkHash);
  }, []);

  const activeMovies = useMemo(() => movies.filter((m) => m.enabled !== false), [movies]);
  const featuredMovie = activeMovies.find((m) => m.featured) || activeMovies[0];
  const heroPreviewUrl =
    featuredMovie?.sources?.[0]?.url ||
    featuredMovie?.seasons?.[0]?.episodes?.[0]?.url ||
    '';

  const isFiltering =
    searchQuery.trim() || filterLang !== 'All' || filterGenre !== 'All' || filterYear !== 'All';

  const filteredMovies = useMemo(() => {
    let list = [...activeMovies];
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (m) => m.title.toLowerCase().includes(q) || (m.cast || '').toLowerCase().includes(q)
      );
    }
    if (filterLang !== 'All') list = list.filter((m) => m.language === filterLang);
    if (filterGenre !== 'All') list = list.filter((m) => m.genre === filterGenre);
    if (filterYear !== 'All') list = list.filter((m) => String(m.year) === filterYear);
    if (sortBy === 'rating') list.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    else list.sort((a, b) => (b.year || 0) - (a.year || 0));
    return list;
  }, [activeMovies, searchQuery, filterLang, filterGenre, filterYear, sortBy]);

  // Auto-unmute home hero preview on first user interaction (without pausing)
  useEffect(() => {
    const unmuteOnInteract = () => {
      const vid = heroVideoRef.current;
      if (!vid || heroPreviewEnded) return;
      try {
        vid.muted = false;
        vid.volume = 1;
        setHeroMuted(false);
        if (vid.paused) {
          const p = vid.play();
          if (p && typeof p.catch === 'function') {
            p.catch(() => {
              // If browser blocks unmuted play, revert to muted and keep playing
              vid.muted = true;
              setHeroMuted(true);
              vid.play().catch(() => {});
            });
          }
        }
      } catch {}
    };
    window.addEventListener('pointerdown', unmuteOnInteract, { once: true });
    window.addEventListener('touchstart', unmuteOnInteract, { once: true });
    window.addEventListener('keydown', unmuteOnInteract, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unmuteOnInteract);
      window.removeEventListener('touchstart', unmuteOnInteract);
      window.removeEventListener('keydown', unmuteOnInteract);
    };
  }, [heroPreviewUrl, heroPreviewEnded]);

  useEffect(() => {
    const el = heroSectionRef.current;
    if (!el || isFiltering) return;
    const observer = new IntersectionObserver(
      ([entry]) => setHeroInView(entry.isIntersecting),
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [featuredMovie?.id, isFiltering, view]);

  useEffect(() => {
    const vid = heroVideoRef.current;
    if (!vid || heroPreviewEnded) return;
    if (heroInView && !selectedMovie && !playingData) vid.play().catch(() => {});
    else vid.pause();
  }, [heroInView, selectedMovie, playingData, heroPreviewEnded]);

  const handleSaveMovie = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    const cleanSources = form.sources.filter((s) => s.url.trim());
    const nextSortOrder = editingId
      ? Number(form.sortOrder ?? 9999)
      : movies.reduce((max, m) => Math.max(max, Number(m.sortOrder ?? 0)), -1) + 1;
    const payload = {
      ...form,
      id: editingId || `m_${Date.now()}`,
      year: Number(form.year) || 2025,
      rating: Number(form.rating) || 8.0,
      recentlyAdded: Boolean(form.recentlyAdded),
      recentlyAddedText:
        safeText(form.recentlyAddedText).trim() ||
        safeText(recentBadgeDefault).trim() ||
        'Recently Added',
      rentPrice: Number(form.rentPrice) || 49,
      rentHours: Number(form.rentHours) || 48,
      sortOrder: nextSortOrder,
      sources: cleanSources
    };
    if (editingId) setMovies((prev) => prev.map((m) => (m.id === editingId ? payload : m)));
    else setMovies((prev) => [...prev, payload]);
    const session = getSavedSession();
    setMovieSaveMsg('Saving to Firebase...');
    const ok = await fbSaveMovieCatalogDoc(payload, safeText(session?.idToken));
    setMovieSaveMsg(ok ? 'Saved to Firebase! Syncing to all users.' : 'Failed to save to Firebase (check console).');
    setTimeout(() => setMovieSaveMsg(''), 3500);
    setForm(emptyForm);
    setEditingId(null);
  };

  const handleMoveMovie = async (index, direction) => {
    const targetIndex = index + direction;
    if (targetIndex < 0 || targetIndex >= movies.length) return;
    const updated = [...movies];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    const reindexed = updated.map((m, idx) => ({ ...m, sortOrder: idx }));
    setMovies(reindexed);
    const session = getSavedSession();
    const token = safeText(session?.idToken);
    setMovieSaveMsg('Updating order in Firebase...');
    await Promise.all([
      fbSaveMovieCatalogDoc(reindexed[index], token),
      fbSaveMovieCatalogDoc(reindexed[targetIndex], token)
    ]);
    setMovieSaveMsg('Order saved to Firebase!');
    setTimeout(() => setMovieSaveMsg(''), 2500);
  };

  const handleDeleteMovie = (id) => {
    setMovies((prev) => prev.filter((m) => m.id !== id));
    const session = getSavedSession();
    fbDeleteMovieCatalogDoc(id, safeText(session?.idToken));
  };

  const handleCopyCatalog = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(movies, null, 2));
      setCopiedMsg('Copied!');
      setTimeout(() => setCopiedMsg(''), 2500);
    } catch {
      setCopiedMsg('Copy failed');
      setTimeout(() => setCopiedMsg(''), 2500);
    }
  };

  const handleSaveAdminSettings = async () => {
    const session = getSavedSession();
    const token = safeText(session?.idToken);
    try {
      localStorage.setItem('cineplay_proxy', proxyUrl.trim());
    } catch {}
    await fbSetFirestoreDoc(
      `artifacts/${appId}/public/data/settings/admin`,
      {
        proxyUrl: proxyUrl.trim(),
        offerEnabled: Boolean(offerEnabled),
        offerPrice: Math.max(1, Number(offerPrice) || 49),
        offerComment: offerComment.trim(),
        offerValidUntil: offerValidUntil.trim(),
        bannerEnabled: Boolean(bannerEnabled),
        bannerText: bannerText.trim(),
        imageBannerEnabled: Boolean(imageBannerEnabled),
        imageBannerUrl: imageBannerUrl.trim(),
        imageBannerLink: imageBannerLink.trim(),
        recentBadgeDefault: recentBadgeDefault.trim() || 'Recently Added',
        chatEnabled: Boolean(chatEnabled),
        updatedAt: Date.now()
      },
      token
    );
    setSaveSettingsMsg('Saved to Firebase!');
    setTimeout(() => setSaveSettingsMsg(''), 3000);
  };

  const handleAddPromoCode = async (e) => {
    e.preventDefault();
    const cleanCode = newPromoCode.trim().toUpperCase().replace(/\s+/g, '');
    const discount = Math.max(1, Math.min(MONTHLY_PLAN_PRICE, Number(newPromoDiscount) || 0));
    if (!cleanCode) return;
    const session = getSavedSession();
    const token = safeText(session?.idToken);
    const ok = await fbSavePromoCode({ code: cleanCode, discount, active: true }, token);
    if (ok) {
      setPromoCodes((prev) => [
        { code: cleanCode, discount, active: true, updatedAt: Date.now() },
        ...prev.filter((p) => p.code !== cleanCode)
      ]);
      setNewPromoCode('');
      setPromoSaveMsg(`Saved promo ${cleanCode} (-₹${discount})!`);
      setTimeout(() => setPromoSaveMsg(''), 3000);
    }
  };

  const handleDeletePromoCode = async (code) => {
    const session = getSavedSession();
    const token = safeText(session?.idToken);
    setPromoCodes((prev) => prev.filter((p) => p.code !== code));
    await fbDeletePromoCode(code, token);
  };

  const handleSubmitSubUtr = async (utrRef, paidAmount = MONTHLY_PLAN_PRICE, promoCodeUsed = '') => {
    const session = getSavedSession();
    const uid = safeText(currentUser?.id || session?.id);
    const token = safeText(session?.idToken);
    if (!uid) throw new Error('NOT_SIGNED_IN');
    const docId = `sub_${uid}`;
    const payload = {
      uid,
      userName: safeText(currentUser?.name || session?.name || 'User'),
      userEmail: safeText(currentUser?.email || session?.email),
      amount: Number(paidAmount),
      utrRef: promoCodeUsed ? `${utrRef} (Promo: ${promoCodeUsed})` : utrRef,
      status: 'pending',
      expiry: 0,
      updatedAt: Date.now()
    };
    await fbSetFirestoreDoc(`artifacts/${appId}/subscription_requests/${encodeURIComponent(docId)}`, payload, token);
    await fbSetFirestoreDoc(
      `artifacts/${appId}/users/${uid}/subscription/info`,
      { status: 'pending', utrRef: payload.utrRef, expiry: 0, updatedAt: Date.now() },
      token
    );
    setSubStatus('pending');
    setSubExpiry(0);
    setSubRequests((prev) => [{ docId, ...payload }, ...prev.filter((r) => r.docId !== docId)]);
  };

  const handleActivateFreePromo = async (promoCodeUsed) => {
    const session = getSavedSession();
    const uid = safeText(currentUser?.id || session?.id);
    const token = safeText(session?.idToken);
    if (!uid) throw new Error('NOT_SIGNED_IN');
    const docId = `sub_${uid}`;
    const expiry = Date.now() + MONTHLY_PLAN_DAYS * 24 * 60 * 60 * 1000;
    const payload = {
      uid,
      userName: safeText(currentUser?.name || session?.name || 'User'),
      userEmail: safeText(currentUser?.email || session?.email),
      amount: 0,
      utrRef: `PROMO:${promoCodeUsed}`,
      status: 'approved',
      expiry,
      updatedAt: Date.now()
    };
    await fbSetFirestoreDoc(`artifacts/${appId}/subscription_requests/${encodeURIComponent(docId)}`, payload, token);
    await fbSetFirestoreDoc(
      `artifacts/${appId}/users/${uid}/subscription/info`,
      payload,
      token
    );
    setSubStatus('approved');
    setSubExpiry(expiry);
    setSubRequests((prev) => [{ docId, ...payload }, ...prev.filter((r) => r.docId !== docId)]);
  };

  const loadSubRequests = async () => {
    const session = getSavedSession();
    const token = safeText(session?.idToken);
    setLoadingSubRequests(true);
    try {
      const list = await fbListAllSubRequests(token);
      list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      setSubRequests(list);
    } finally {
      setLoadingSubRequests(false);
    }
  };

  useEffect(() => {
    if (!adminUnlocked) return;
    loadSubRequests();
    const interval = setInterval(loadSubRequests, 5000);
    return () => clearInterval(interval);
  }, [adminUnlocked]);

  // Poll user chat messages when chat drawer is open
  useEffect(() => {
    if (!currentUser?.id || !chatOpen) return;
    let cancelled = false;
    const load = async () => {
      const session = getSavedSession();
      const msgs = await fbListChatMessages(currentUser.id, safeText(session?.idToken)).catch(() => []);
      if (!cancelled) setUserChatMessages(msgs);
    };
    load();
    const interval = setInterval(load, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [currentUser?.id, chatOpen]);

  // Poll admin chat threads when Admin is unlocked
  useEffect(() => {
    if (!adminUnlocked) return;
    let cancelled = false;
    const loadThreads = async () => {
      const session = getSavedSession();
      const threads = await fbListChatThreads(safeText(session?.idToken)).catch(() => []);
      threads.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      if (!cancelled) {
        setAdminChatThreads(threads);
        if (!selectedChatUid && threads.length > 0) setSelectedChatUid(threads[0].uid);
      }
    };
    loadThreads();
    const interval = setInterval(loadThreads, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [adminUnlocked, selectedChatUid]);

  // Poll selected thread messages in Admin Chat tab
  useEffect(() => {
    if (!adminUnlocked || adminTab !== 'chat' || !selectedChatUid) return;
    let cancelled = false;
    const loadMsgs = async () => {
      const session = getSavedSession();
      const msgs = await fbListChatMessages(selectedChatUid, safeText(session?.idToken)).catch(() => []);
      if (!cancelled) setAdminChatMessages(msgs);
    };
    loadMsgs();
    const interval = setInterval(loadMsgs, 4000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [adminUnlocked, adminTab, selectedChatUid]);

  const handleSendUserChat = async (e) => {
    e.preventDefault();
    const text = userChatInput.trim();
    if (!text || !currentUser?.id) return;
    setUserChatInput('');
    const session = getSavedSession();
    await fbSendChatMessage(currentUser.id, 'user', text, currentUser, safeText(session?.idToken));
    const msgs = await fbListChatMessages(currentUser.id, safeText(session?.idToken)).catch(() => []);
    setUserChatMessages(msgs);
  };

  const handleSendAdminChat = async (e) => {
    e.preventDefault();
    const text = adminChatInput.trim();
    if (!text || !selectedChatUid) return;
    setAdminChatInput('');
    const session = getSavedSession();
    const thread = adminChatThreads.find((t) => t.uid === selectedChatUid);
    await fbSendChatMessage(
      selectedChatUid,
      'admin',
      text,
      { name: thread?.userName || 'User', email: thread?.userEmail || '' },
      safeText(session?.idToken)
    );
    const msgs = await fbListChatMessages(selectedChatUid, safeText(session?.idToken)).catch(() => []);
    setAdminChatMessages(msgs);
  };

  const handleReviewSub = async (req, decision, customDays = MONTHLY_PLAN_DAYS) => {
    const session = getSavedSession();
    const token = safeText(session?.idToken);
    const days = Math.max(0, Number(customDays) || 0);
    const expiry =
      decision === 'approved'
        ? days > 0
          ? Date.now() + days * 24 * 60 * 60 * 1000
          : Date.now()
        : 0;
    const updatedFields = {
      uid: req.uid,
      userName: safeText(req.userName || 'User'),
      userEmail: safeText(req.userEmail || ''),
      amount: Number(req.amount || MONTHLY_PLAN_PRICE),
      utrRef: safeText(req.utrRef || ''),
      status: decision,
      expiry,
      reviewedAt: Date.now()
    };
    await fbSetFirestoreDoc(
      `artifacts/${appId}/subscription_requests/${encodeURIComponent(req.docId)}`,
      updatedFields,
      token
    );
    if (req.uid) {
      await fbSetFirestoreDoc(
        `artifacts/${appId}/users/${req.uid}/subscription/info`,
        updatedFields,
        token
      );
    }
    if (currentUser?.id === req.uid) {
      setSubStatus(decision);
      setSubExpiry(expiry);
    }
    setSubRequests((prev) =>
      prev.map((item) => (item.docId === req.docId ? { ...item, ...updatedFields } : item))
    );
  };

  const handleManualActivateSub = async (e) => {
    e.preventDefault();
    const targetInput = manualSubEmail.trim();
    const cleanLower = targetInput.toLowerCase();
    const days = Math.max(1, Number(manualSubDays) || MONTHLY_PLAN_DAYS);
    if (!targetInput) return;

    setManualSubLoading(true);
    setManualSubMsg('');
    const session = getSavedSession();
    const token = safeText(session?.idToken);

    try {
      let targetUid = '';
      let targetName = 'User';
      let targetEmail = targetInput.includes('@') ? cleanLower : '';

      const existing = subRequests.find(
        (r) =>
          (r.userEmail && r.userEmail.toLowerCase() === cleanLower) ||
          r.uid === targetInput
      );
      if (existing) {
        targetUid = existing.uid;
        targetName = safeText(existing.userName || 'User');
        targetEmail = safeText(existing.userEmail || targetEmail);
      }

      if (!targetUid && targetInput.includes('@')) {
        const dirEntry = await fbGetFirestoreDoc(
          `artifacts/${appId}/public/data/user_directory/${encodeURIComponent(cleanLower)}`,
          token
        ).catch(() => null);
        if (dirEntry?.uid) {
          targetUid = safeText(dirEntry.uid);
          targetName = safeText(dirEntry.name || targetName);
          targetEmail = safeText(dirEntry.email || targetEmail);
        }
      }

      if (!targetUid && targetInput.includes('@')) {
        const chatMatch = adminChatThreads.find(
          (t) => t.userEmail && t.userEmail.toLowerCase() === cleanLower
        );
        if (chatMatch?.uid) {
          targetUid = chatMatch.uid;
          targetName = safeText(chatMatch.userName || targetName);
          targetEmail = safeText(chatMatch.userEmail || targetEmail);
        }
      }

      if (!targetUid) {
        const usersUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
          firebaseConfig.projectId
        )}/databases/(default)/documents/artifacts/${encodeURIComponent(appId)}/users?pageSize=200`;
        let res = await fetch(usersUrl, {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (!res.ok && token) res = await fetch(usersUrl);
        if (res.ok) {
          const data = await res.json();
          const userDocs = data.documents || [];
          for (const d of userDocs) {
            const uid = d.name.split('/').pop();
            if (uid === targetInput) {
              targetUid = uid;
              break;
            }
            const profile = await fbGetFirestoreDoc(
              `artifacts/${appId}/users/${uid}/profile/info`,
              token
            ).catch(() => null);
            if (profile && safeText(profile.email).toLowerCase() === cleanLower) {
              targetUid = uid;
              targetName = safeText(profile.name || 'User');
              targetEmail = safeText(profile.email);
              break;
            }
          }
        }
      }

      if (!targetUid && !targetInput.includes('@')) {
        targetUid = targetInput;
      }

      if (!targetUid) {
        setManualSubMsg('User not found. Enter their exact registered Email or UID.');
        return;
      }

      const docId = `sub_${targetUid}`;
      const expiry = Date.now() + days * 24 * 60 * 60 * 1000;
      const updatedFields = {
        uid: targetUid,
        userName: targetName,
        userEmail: targetEmail,
        amount: activePlanPrice,
        utrRef: manualSubNote.trim() ? `MANUAL:${manualSubNote.trim()}` : 'MANUAL:ADMIN',
        status: 'approved',
        expiry,
        updatedAt: Date.now(),
        reviewedAt: Date.now()
      };

      await fbSetFirestoreDoc(
        `artifacts/${appId}/subscription_requests/${encodeURIComponent(docId)}`,
        updatedFields,
        token
      );
      await fbSetFirestoreDoc(
        `artifacts/${appId}/users/${targetUid}/subscription/info`,
        updatedFields,
        token
      );

      if (currentUser?.id === targetUid) {
        setSubStatus('approved');
        setSubExpiry(expiry);
      }
      setSubRequests((prev) => [
        { docId, ...updatedFields },
        ...prev.filter((item) => item.docId !== docId)
      ]);

      setManualSubEmail('');
      setManualSubNote('');
      setManualSubMsg(`Activated ${targetEmail || targetUid} for ${days} days!`);
      setTimeout(() => setManualSubMsg(''), 4000);
    } catch {
      setManualSubMsg('Could not activate subscription. Please try again.');
    } finally {
      setManualSubLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0a0a0c] text-zinc-100 font-sans">
      <style>{`
        @keyframes cineplay-marquee {
          0% { transform: translateX(100%); }
          100% { transform: translateX(-100%); }
        }
        .animate-cineplay-marquee {
          display: inline-block;
          white-space: nowrap;
          animation: cineplay-marquee 26s linear infinite;
        }
        .animate-cineplay-marquee:hover {
          animation-play-state: paused;
        }
      `}</style>
      <header className="sticky top-0 z-30 bg-[#0a0a0c]/80 backdrop-blur-xl border-b border-white/5">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6 sm:gap-10">
            <button
              onClick={() => {
                setView('home');
                if (window.location.hash === '#admin') {
                  window.history.replaceState(null, '', window.location.pathname + window.location.search);
                }
                setSearchQuery('');
                setFilterLang('All');
                setFilterGenre('All');
                setFilterYear('All');
              }}
              className="flex items-center gap-2 group"
            >
              <svg
                viewBox="0 0 40 40"
                className="w-8 h-8 sm:w-9 sm:h-9 shrink-0 drop-shadow-[0_0_10px_rgba(229,9,20,0.45)] transition-transform group-hover:scale-105"
                fill="none"
              >
                <defs>
                  <linearGradient id="cpRedGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                    <stop offset="0%" stopColor="#ff3b46" />
                    <stop offset="100%" stopColor="#b20710" />
                  </linearGradient>
                </defs>
                <path
                  d="M31.5 11.2A14.5 14.5 0 1 0 31.5 28.8"
                  stroke="url(#cpRedGrad)"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                <path
                  d="M31.5 11.2A14.5 14.5 0 1 0 31.5 28.8"
                  stroke="#0a0a0c"
                  strokeWidth="2.2"
                  strokeDasharray="2 3.2"
                  strokeLinecap="butt"
                  opacity="0.7"
                />
                <path d="M16.5 13.5L28 20L16.5 26.5V13.5Z" fill="url(#cpRedGrad)" />
              </svg>
              <span className="text-xl sm:text-2xl font-black tracking-tight">
                <span className="text-white">Cine</span>
                <span className="text-[#E50914]">Play</span>
              </span>
            </button>
            <nav className="hidden md:flex items-center gap-1 text-sm font-medium bg-white/5 rounded-full p-1 border border-white/5">
              <button
                onClick={() => {
                  setView('home');
                  setSearchQuery('');
                  setFilterLang('All');
                  setFilterGenre('All');
                  setFilterYear('All');
                }}
                className={`px-3.5 py-1 rounded-full transition ${
                  view === 'home' && filterLang === 'All'
                    ? 'bg-white text-black font-semibold'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                Home
              </button>
              <button
                onClick={() => {
                  setView('home');
                  setFilterLang('Telugu');
                }}
                className={`px-3.5 py-1 rounded-full transition ${
                  filterLang === 'Telugu' ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:text-white'
                }`}
              >
                Movies
              </button>
              <button
                onClick={() => {
                  setView('home');
                  setFilterLang('Hindi');
                }}
                className={`px-3.5 py-1 rounded-full transition ${
                  filterLang === 'Hindi' ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:text-white'
                }`}
              >
                TV
              </button>
              <button
                onClick={() => {
                  setView('home');
                  setFilterLang('English');
                }}
                className={`px-3.5 py-1 rounded-full transition ${
                  filterLang === 'English' ? 'bg-white text-black font-semibold' : 'text-zinc-300 hover:text-white'
                }`}
              >
                Discover
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative hidden sm:block w-56">
              <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setView('home');
                }}
                placeholder="Search movies..."
                className="w-full pl-9 pr-4 py-1.5 rounded-full bg-white/5 border border-white/10 text-sm text-white outline-none"
              />
            </div>

            {currentUser ? (
              <div className="relative">
                <button
                  onClick={() => setShowProfileMenu((prev) => !prev)}
                  className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition"
                >
                  {currentUser.avatar ? (
                    <img
                      src={currentUser.avatar}
                      alt={safeText(currentUser.name)}
                      className="w-6 h-6 rounded-full object-cover border border-white/20"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-full bg-[#E50914] text-white text-xs font-bold flex items-center justify-center uppercase">
                      {(safeText(currentUser.name).trim() || 'U').charAt(0)}
                    </span>
                  )}
                  <span className="hidden sm:inline max-w-[100px] truncate">{safeChild(currentUser.name)}</span>
                </button>
                {showProfileMenu && (
                  <div className="absolute right-0 mt-2 w-60 bg-[#181818] border border-zinc-800 rounded-2xl p-3 shadow-2xl z-40 space-y-2">
                    <div className="px-2 py-1 border-b border-zinc-800 space-y-0.5">
                      <p className="text-sm font-bold text-white truncate">{safeChild(currentUser.name)}</p>
                      <p className="text-[11px] text-zinc-400 truncate">{safeChild(currentUser.email)}</p>
                      {(currentUser.gender || currentUser.dob) && (
                        <p className="text-[11px] text-zinc-400 truncate">
                          {[safeText(currentUser.gender), safeText(currentUser.dob)].filter(Boolean).join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        setShowProfileMenu(false);
                        setView('profile');
                      }}
                      className="w-full px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-2 transition"
                    >
                      <UserIcon className="w-3.5 h-3.5" /> View Profile
                    </button>
                    <button
                      onClick={handleLogout}
                      className="w-full px-3 py-2 rounded-xl bg-white/5 hover:bg-red-950/70 text-red-400 text-xs font-semibold flex items-center gap-2 transition"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                onClick={() => {
                  setAuthModalMode('login');
                  setShowAuthModal(true);
                }}
                className="px-3.5 py-1.5 rounded-full bg-white hover:bg-zinc-200 text-black text-xs sm:text-sm font-bold flex items-center gap-1.5 transition"
              >
                <UserIcon className="w-4 h-4" /> Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* ==================== REAL-TIME SCROLLING BANNER ==================== */}
      {view === 'home' && bannerEnabled && bannerText.trim() && (
        <div className="w-full bg-white/[0.04] backdrop-blur-md text-zinc-200 text-xs font-medium py-1.5 overflow-hidden border-b border-white/10 relative z-20 flex items-center">
          <div className="animate-cineplay-marquee px-6 inline-flex items-center gap-2 tracking-wide">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E50914] animate-pulse shrink-0" />
            <span>{bannerText}</span>
          </div>
        </div>
      )}

      {/* ==================== HOME VIEW ==================== */}
      {view === 'home' && (
        canBrowseHome ? (
          <main className="pb-20">
            {!isFiltering && imageBannerEnabled && imageBannerUrl.trim() ? (
              <section className="max-w-[1600px] mx-auto px-4 sm:px-8 pt-6 pb-2">
                <div className="relative w-full h-[220px] sm:h-[340px] md:h-[420px] rounded-2xl overflow-hidden border border-white/10 bg-zinc-950 shadow-2xl">
                  {imageBannerLink.trim() ? (
                    <a
                      href={imageBannerLink.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full h-full group"
                    >
                      <img
                        src={imageBannerUrl.trim()}
                        alt="Special Occasion Banner"
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                      />
                    </a>
                  ) : (
                    <img
                      src={imageBannerUrl.trim()}
                      alt="Special Occasion Banner"
                      className="w-full h-full object-cover"
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-transparent pointer-events-none" />
                  {!isSubscribed && (
                    <div className="absolute bottom-4 left-4 sm:bottom-6 sm:left-6 z-10 flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setShowSubModal(true)}
                        className="px-5 py-2 sm:px-6 sm:py-2.5 rounded-full bg-[#E50914] hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow-xl transition backdrop-blur-sm flex items-center gap-2"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        {subStatus === 'pending' ? 'Subscription Pending' : `Subscribe ₹${activePlanPrice}/mo`}
                      </button>
                    </div>
                  )}
                </div>
              </section>
            ) : (
              !isFiltering && featuredMovie && (
                <section ref={heroSectionRef} className="relative h-[68vh] sm:h-[82vh] w-full overflow-hidden -mt-16 bg-black">
                  <img src={featuredMovie.backdrop || featuredMovie.poster} alt={featuredMovie.title} className="w-full h-full object-cover" />
                  {heroPreviewUrl && !heroPreviewEnded && !selectedMovie && !playingData && (
                    <video
                      key={heroPreviewUrl}
                      ref={heroVideoRef}
                      src={heroPreviewUrl}
                      muted={heroMuted}
                      playsInline
                      preload="metadata"
                      onLoadedMetadata={(e) => {
                        const vid = e.currentTarget;
                        const dur = vid.duration || 0;
                        if (dur > 90) {
                          const s = dur * 0.1 + Math.random() * (dur * 0.5);
                          heroStartOffsetRef.current = s;
                          vid.currentTime = s;
                        }
                        vid.play().catch(() => { setHeroMuted(true); vid.muted = true; vid.play().catch(() => {}); });
                      }}
                      onPlaying={() => setHeroPreviewReady(true)}
                      onTimeUpdate={(e) => {
                        if (e.currentTarget.currentTime - heroStartOffsetRef.current >= 60) {
                          e.currentTarget.pause();
                          setHeroPreviewEnded(true);
                        }
                      }}
                      className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${heroPreviewReady ? 'opacity-100' : 'opacity-0'}`}
                    />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-r from-[#0a0a0c] via-[#0a0a0c]/65 to-transparent pointer-events-none" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0c] via-transparent to-black/50 pointer-events-none" />
                  {heroPreviewUrl && heroPreviewReady && !heroPreviewEnded && (
                    <button
                      onClick={() => {
                        const next = !heroMuted;
                        setHeroMuted(next);
                        if (heroVideoRef.current) { heroVideoRef.current.muted = next; if (!next) heroVideoRef.current.volume = 1; }
                      }}
                      className="absolute bottom-24 sm:bottom-28 right-4 sm:right-12 z-20 p-2 rounded-full bg-black/60 hover:bg-black/85 border border-white/25 text-white transition"
                    >
                      {heroMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                  )}
                  <div className="absolute bottom-20 sm:bottom-28 left-4 sm:left-12 max-w-2xl space-y-4 sm:space-y-5 z-10">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur border border-white/15 text-xs font-semibold text-white">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400" /> #1 in movies
                    </div>
                    {featuredMovie.logo ? (
                      <img
                        src={featuredMovie.logo}
                        alt={featuredMovie.title}
                        className="max-h-24 sm:max-h-36 max-w-[260px] sm:max-w-[420px] object-contain drop-shadow-2xl"
                      />
                    ) : (
                      <h1 className="text-4xl sm:text-6xl font-black text-white leading-tight drop-shadow-2xl">
                        {featuredMovie.title}
                      </h1>
                    )}
                    <p className="text-zinc-200 text-sm sm:text-base line-clamp-3 drop-shadow">
                      {featuredMovie.description}
                    </p>
                    <div className="flex flex-wrap gap-3 pt-2">
                      <button
                        onClick={() => {
                          const ep = featuredMovie.seasons?.[0]?.episodes?.[0]
                            ? { ...featuredMovie.seasons[0].episodes[0], season: featuredMovie.seasons[0].number }
                            : null;
                          if (featuredMovie.isFree || isSubscribed) {
                            setPlayingData({ movie: featuredMovie, episode: ep });
                          } else {
                            setShowSubModal(true);
                          }
                        }}
                        className="px-7 py-2.5 sm:py-3 rounded-full bg-white hover:bg-zinc-200 text-black font-bold text-sm sm:text-base flex items-center gap-2 transition shadow-lg"
                      >
                        <Play className="w-5 h-5 fill-current" />
                        {featuredMovie.isFree
                          ? 'Watch Free'
                          : isSubscribed
                          ? 'Play'
                          : `Subscribe ₹${activePlanPrice}/mo`}
                      </button>
                      <button
                        onClick={() => setSelectedMovie(featuredMovie)}
                        className="px-7 py-2.5 sm:py-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 text-white font-semibold text-sm sm:text-base flex items-center gap-2 transition backdrop-blur-md"
                      >
                        <AlertCircle className="w-5 h-5" /> More info
                      </button>
                    </div>
                  </div>
                </section>
              )
            )}

            <div className="max-w-[1600px] mx-auto px-4 sm:px-8 space-y-10 mt-8">
              <div className="flex flex-wrap items-center gap-2 sm:gap-3 bg-white/[0.04] backdrop-blur-xl border border-white/10 p-3 rounded-2xl">
                <select
                  value={filterLang}
                  onChange={(e) => setFilterLang(e.target.value)}
                  className="bg-black/70 border border-white/10 rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-zinc-200"
                >
                  <option value="All">All Languages</option>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
                <select
                  value={filterGenre}
                  onChange={(e) => setFilterGenre(e.target.value)}
                  className="bg-black/70 border border-white/10 rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-zinc-200"
                >
                  <option value="All">All Genres</option>
                  {GENRES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  className="bg-black/70 border border-white/10 rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-zinc-200"
                >
                  {['All', ...Array.from(new Set(activeMovies.map((m) => String(m.year))))].map((y) => (
                    <option key={y} value={y}>{y === 'All' ? 'All Years' : y}</option>
                  ))}
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="bg-black/70 border border-white/10 rounded-full px-3.5 py-1.5 text-xs sm:text-sm text-zinc-200"
                >
                  <option value="latest">Latest First</option>
                  <option value="rating">Top Rated</option>
                </select>
                {isFiltering && (
                  <button
                    onClick={() => {
                      setSearchQuery('');
                      setFilterLang('All');
                      setFilterGenre('All');
                      setFilterYear('All');
                    }}
                    className="ml-auto text-xs text-[#E50914] font-semibold hover:underline px-2"
                  >
                    Clear Filters
                  </button>
                )}
              </div>

              {isFiltering ? (
                <div className="space-y-4">
                  <h2 className="text-lg font-bold text-white">Results ({filteredMovies.length})</h2>
                  <div className="flex flex-wrap gap-4">
                    {filteredMovies.map((m, idx) => (
                      <MovieCard key={m.id} movie={m} idx={idx} onSelect={setSelectedMovie} defaultRecentLabel={recentBadgeDefault} />
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  <MovieRow
                    title="Top 10 today"
                    movies={[...activeMovies].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 10)}
                    onSelect={setSelectedMovie}
                    ranked
                    defaultRecentLabel={recentBadgeDefault}
                  />
                  <MovieRow
                    title="Watch Free"
                    movies={activeMovies.filter((m) => m.isFree)}
                    onSelect={setSelectedMovie}
                    defaultRecentLabel={recentBadgeDefault}
                  />
                  <MovieRow
                    title="Trending now"
                    iconType="trending"
                    movies={activeMovies.filter((m) => m.trending)}
                    onSelect={setSelectedMovie}
                    defaultRecentLabel={recentBadgeDefault}
                  />
                  <MovieRow
                    title="Upcoming releases"
                    iconType="calendar"
                    movies={activeMovies.filter((m) => m.upcoming)}
                    onSelect={setSelectedMovie}
                    defaultRecentLabel={recentBadgeDefault}
                  />
                  <MovieRow
                    title="New releases"
                    iconType="calendar"
                    movies={[...activeMovies].sort((a, b) => (b.year || 0) - (a.year || 0))}
                    onSelect={setSelectedMovie}
                    defaultRecentLabel={recentBadgeDefault}
                  />
                  <MovieRow
                    title="New seasons & shows"
                    iconType="tv"
                    movies={activeMovies.filter((m) => m.type === 'Web Series')}
                    onSelect={setSelectedMovie}
                    defaultRecentLabel={recentBadgeDefault}
                  />
                  {LANGUAGES.map((lang) => (
                    <MovieRow
                      key={lang}
                      title={`${lang} Movies`}
                      movies={activeMovies.filter((m) => m.language === lang && m.type === 'Movie')}
                      onSelect={setSelectedMovie}
                      defaultRecentLabel={recentBadgeDefault}
                    />
                  ))}
                </>
              )}
            </div>
          </main>
        ) : (
          <main className="max-w-lg mx-auto px-4 py-20 text-center">
            <div className="bg-[#181818] border border-white/10 rounded-3xl p-8 sm:p-10 shadow-2xl space-y-5">
              <div className="w-14 h-14 rounded-2xl bg-[#E50914]/15 border border-[#E50914]/40 text-[#E50914] flex items-center justify-center mx-auto">
                <UserIcon className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <h1 className="text-2xl sm:text-3xl font-black text-white">Sign in to watch CinePlay</h1>
                <p className="text-sm text-zinc-400">
                  Please create an account or log in to browse movies, resume playback, and manage your rentals.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  onClick={() => {
                    setAuthModalMode('login');
                    setShowAuthModal(true);
                  }}
                  className="flex-1 py-3 rounded-full bg-[#E50914] hover:bg-red-700 text-white font-bold text-sm sm:text-base transition shadow-lg"
                >
                  Sign In
                </button>
                <button
                  onClick={() => {
                    setAuthModalMode('signup');
                    setShowAuthModal(true);
                  }}
                  className="flex-1 py-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white font-bold text-sm sm:text-base transition"
                >
                  Create Account
                </button>
              </div>
            </div>
          </main>
        )
      )}

      {/* ==================== PROFILE VIEW ==================== */}
      {view === 'profile' && (
        <main className="max-w-4xl mx-auto px-4 sm:px-8 py-10 space-y-6">
          {!currentUser ? (
            <div className="bg-[#181818] border border-white/10 rounded-3xl p-8 text-center space-y-4">
              <h1 className="text-2xl font-black text-white">Sign in to view Profile</h1>
              <button
                onClick={() => {
                  setAuthModalMode('login');
                  setShowAuthModal(true);
                }}
                className="px-6 py-2.5 rounded-full bg-[#E50914] hover:bg-red-700 text-white text-sm font-bold transition"
              >
                Sign In
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-4 bg-[#181818] border border-white/10 rounded-3xl p-6 sm:p-8">
                <div className="flex items-center gap-4">
                  <label
                    className="relative w-16 h-16 rounded-2xl overflow-hidden bg-[#E50914] text-white text-2xl font-black flex items-center justify-center uppercase shrink-0 cursor-pointer group border border-white/15"
                    title="Change Profile Picture"
                  >
                    {currentUser.avatar ? (
                      <img src={currentUser.avatar} alt={currentUser.name} className="w-full h-full object-cover" />
                    ) : (
                      (String(currentUser.name || 'U').trim() || 'U').charAt(0)
                    )}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-[10px] font-bold tracking-wide transition">
                      Edit
                    </div>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="hidden"
                    />
                  </label>
                  <div className="space-y-1">
                    <h1 className="text-2xl sm:text-3xl font-black text-white">
                      {currentUser.name || 'User'}
                    </h1>
                    <p className="text-sm text-zinc-400">{currentUser.email}</p>
                    <div className="flex items-center gap-2 pt-0.5">
                      <label className="text-[11px] font-semibold text-amber-400 hover:underline cursor-pointer">
                        Change Photo
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleAvatarUpload}
                          className="hidden"
                        />
                      </label>
                      {avatarSaveMsg && (
                        <span className="text-[11px] text-emerald-400 font-semibold">{avatarSaveMsg}</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setView('home')}
                    className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition"
                  >
                    Back to Home
                  </button>
                  <button
                    onClick={handleLogout}
                    className="px-4 py-2 rounded-full bg-red-950/70 hover:bg-red-900 text-red-300 text-xs font-semibold flex items-center gap-1.5 transition"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Sign Out
                  </button>
                </div>
              </div>

              <div className="bg-[#181818] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-bold text-white">
                    Monthly Subscription (
                    {isOfferLive && (
                      <span className="line-through text-zinc-400 mr-1 font-normal">₹{MONTHLY_PLAN_PRICE}</span>
                    )}
                    ₹{activePlanPrice}/mo)
                  </h2>
                  {isOfferLive && offerComment && (
                    <p className="text-[11px] font-bold text-amber-400 mt-0.5">
                      {offerComment}
                      {offerValidUntil ? ` · Valid until ${formatDate(new Date(`${offerValidUntil}T23:59:59`).getTime())}` : ''}
                    </p>
                  )}
                  <p className="text-xs text-zinc-400 mt-1">
                    {isSubscribed
                      ? `Active — ${subDaysLeft} days remaining (expires ${formatDate(subExpiry)})`
                      : subStatus === 'pending'
                      ? 'Pending Admin verification of your UTR payment'
                      : subStatus === 'approved' && subExpiry > 0
                      ? `Expired on ${formatDate(subExpiry)} — renew to unlock all Pro movies`
                      : 'Not subscribed — unlock all Pro movies for 30 days'}
                  </p>
                </div>
                <button
                  onClick={() => setShowSubModal(true)}
                  className="px-4 py-2 rounded-full bg-[#E50914] hover:bg-red-700 text-white text-xs font-bold transition"
                >
                  {isSubscribed ? 'View Plan' : subStatus === 'approved' && subExpiry > 0 ? 'Renew Plan' : 'Subscribe Now'}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-[#181818] border border-white/10 rounded-2xl p-5 space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">Full Name</p>
                  <p className="text-base font-bold text-white">{currentUser.name || '—'}</p>
                </div>
                <div className="bg-[#181818] border border-white/10 rounded-2xl p-5 space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">Email Address</p>
                  <p className="text-base font-bold text-white break-all">{currentUser.email || '—'}</p>
                </div>
                <div className="bg-[#181818] border border-white/10 rounded-2xl p-5 space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">Gender</p>
                  <p className="text-base font-bold text-white">{currentUser.gender || 'Not set'}</p>
                </div>
                <div className="bg-[#181818] border border-white/10 rounded-2xl p-5 space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold">Date of Birth</p>
                  <p className="text-base font-bold text-white">{currentUser.dob || 'Not set'}</p>
                </div>
              </div>

              <form onSubmit={handleChangePassword} className="bg-[#181818] border border-white/10 rounded-2xl p-6 space-y-4">
                <div>
                  <h2 className="text-base font-bold text-white">Change Password</h2>
                  <p className="text-xs text-zinc-400">Update your CinePlay account password (minimum 6 characters).</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="password"
                    placeholder="New Password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-[#E50914] text-sm text-white outline-none"
                  />
                  <input
                    type="password"
                    placeholder="Confirm New Password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-[#E50914] text-sm text-white outline-none"
                  />
                </div>
                {passwordError && <p className="text-xs text-red-400 font-medium">{passwordError}</p>}
                {passwordMsg && <p className="text-xs text-emerald-400 font-medium">{passwordMsg}</p>}
                <button
                  type="submit"
                  disabled={updatingPassword}
                  className="px-5 py-2.5 rounded-full bg-[#E50914] hover:bg-red-700 disabled:opacity-60 text-white text-xs font-bold transition"
                >
                  {updatingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            </>
          )}
        </main>
      )}

      {/* ==================== ADMIN VIEW ==================== */}
      {view === 'admin' && (
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          {!adminUnlocked ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (pinInput === ADMIN_PIN) { setAdminUnlocked(true); setPinError(''); }
                else setPinError('Invalid PIN.');
              }}
              className="max-w-sm mx-auto mt-16 bg-zinc-950 border border-zinc-800 rounded-2xl p-6 text-center space-y-4"
            >
              <Shield className="w-10 h-10 text-amber-400 mx-auto" />
              <h2 className="text-xl font-bold text-white">Admin Dashboard</h2>
              <input
                type="password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter PIN"
                className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-center text-white tracking-widest outline-none focus:border-amber-500"
              />
              {pinError && <p className="text-xs text-red-400">{pinError}</p>}
              <button type="submit" className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold">Unlock Admin</button>
            </form>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>
                  <p className="text-xs text-zinc-400">Synced with Firebase Firestore across all devices.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button onClick={handleCopyCatalog} className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-400 text-xs font-semibold flex items-center gap-1.5">
                    <Copy className="w-3.5 h-3.5" /> {copiedMsg || 'Copy Catalog JSON'}
                  </button>
                  <button onClick={() => setAdminUnlocked(false)} className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 text-xs flex items-center gap-1.5">
                    <LogOut className="w-4 h-4" /> Lock
                  </button>
                </div>
              </div>
              {/* 4 SECTION TABS */}
              <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-zinc-950 border border-zinc-800">
                {[
                  { id: 'movies', label: 'Movies', count: movies.length },
                  { id: 'subscriptions', label: 'Subscriptions', count: pendingSubCount, alert: pendingSubCount > 0 },
                  { id: 'chat', label: 'Chat', count: adminChatThreads.length },
                  { id: 'settings', label: 'Settings', count: 0 }
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAdminTab(tab.id)}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition ${
                      adminTab === tab.id
                        ? 'bg-[#E50914] text-white shadow'
                        : 'text-zinc-400 hover:text-white hover:bg-white/5'
                    }`}
                  >
                    <span>{tab.label}</span>
                    {tab.count > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                          tab.alert
                            ? 'bg-amber-400 text-black'
                            : adminTab === tab.id
                            ? 'bg-white/20 text-white'
                            : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {tab.count}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* TAB 1: MOVIES */}
              {adminTab === 'movies' && (
                <div className="space-y-6">
                  <form onSubmit={handleSaveMovie} className="bg-zinc-950 border border-zinc-800 rounded-2xl p-5 sm:p-6 space-y-4">
                    <h2 className="text-lg font-bold text-white">{editingId ? 'Edit Movie' : 'Add New Movie / Series'}</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <input required placeholder="Movie Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                      <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white">
                        <option value="Movie">Movie</option>
                        <option value="Web Series">Web Series</option>
                      </select>
                      <select value={form.language} onChange={(e) => setForm({ ...form, language: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white">
                        {LANGUAGES.map((l) => <option key={l} value={l}>{l}</option>)}
                      </select>
                      <select value={form.genre} onChange={(e) => setForm({ ...form, genre: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white">
                        {GENRES.map((g) => <option key={g} value={g}>{g}</option>)}
                      </select>
                      <input type="number" placeholder="Year" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                      <input type="number" step="0.1" placeholder="IMDb Rating" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                      <input placeholder="Poster URL" value={form.poster} onChange={(e) => setForm({ ...form, poster: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white sm:col-span-2" />
                      <input placeholder="Backdrop URL" value={form.backdrop} onChange={(e) => setForm({ ...form, backdrop: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                      <input placeholder="Movie Logo URL (Optional PNG)" value={form.logo || ''} onChange={(e) => setForm({ ...form, logo: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white sm:col-span-2" />
                      <input type="date" value={form.releaseDate || ''} onChange={(e) => setForm({ ...form, releaseDate: e.target.value })} className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                    </div>
                    <textarea placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-zinc-300">Video Sources</label>
                        <button type="button" onClick={() => setForm({ ...form, sources: [...form.sources, { label: 'Mirror', quality: '720p', url: '' }] })} className="text-xs text-[#E50914] hover:underline flex items-center gap-1 font-semibold">
                          <Plus className="w-3.5 h-3.5" /> Add Source
                        </button>
                      </div>
                      {form.sources.map((src, i) => (
                        <div key={i} className="flex flex-col sm:flex-row gap-2">
                          <select value={src.quality} onChange={(e) => { const s = [...form.sources]; s[i].quality = e.target.value; setForm({ ...form, sources: s }); }} className="px-2 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white">
                            {QUALITIES.map((q) => <option key={q} value={q}>{q}</option>)}
                          </select>
                          <input placeholder="https://example.com/movie.mp4" value={src.url} onChange={(e) => { const s = [...form.sources]; s[i].url = e.target.value; setForm({ ...form, sources: s }); }} className="flex-1 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white" />
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs">
                      <label className="flex items-center gap-2"><input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} className="accent-[#E50914]" /> Featured</label>
                      <label className="flex items-center gap-2"><input type="checkbox" checked={form.trending} onChange={(e) => setForm({ ...form, trending: e.target.checked })} className="accent-[#E50914]" /> Trending</label>
                      <label className="flex items-center gap-2"><input type="checkbox" checked={form.upcoming} onChange={(e) => setForm({ ...form, upcoming: e.target.checked })} className="accent-amber-400" /> Upcoming</label>
                      <label className="flex items-center gap-2 text-emerald-400 font-semibold"><input type="checkbox" checked={Boolean(form.isFree)} onChange={(e) => setForm({ ...form, isFree: e.target.checked })} className="accent-emerald-400" /> Free Movie</label>
                      <label className="flex items-center gap-2 text-[#ff6b72] font-semibold"><input type="checkbox" checked={Boolean(form.recentlyAdded)} onChange={(e) => setForm({ ...form, recentlyAdded: e.target.checked })} className="accent-[#E50914]" /> Recently Added Badge</label>
                      <label className="flex items-center gap-2"><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} className="accent-[#E50914]" /> Enabled</label>
                    </div>
                    {form.recentlyAdded && (
                      <div className="max-w-sm">
                        <input
                          type="text"
                          placeholder={`Custom badge text (default: ${recentBadgeDefault})`}
                          value={form.recentlyAddedText || ''}
                          onChange={(e) => setForm({ ...form, recentlyAddedText: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-[#E50914]/50 text-xs text-white outline-none focus:border-[#E50914]"
                        />
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-3">
                      <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#E50914] hover:bg-red-700 text-white font-bold text-sm transition">{editingId ? 'Update Movie' : 'Add Movie'}</button>
                      {editingId && <button type="button" onClick={() => { setForm(emptyForm); setEditingId(null); }} className="px-4 py-2.5 rounded-lg bg-zinc-800 text-white text-sm">Cancel</button>}
                      {movieSaveMsg && <span className="text-xs font-semibold text-emerald-400">{movieSaveMsg}</span>}
                    </div>
                  </form>

                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-900">
                    {movies.map((m, idx) => (
                      <div key={m.id} className="p-4 flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="text-xs font-mono text-zinc-500 w-5 text-center shrink-0">
                            {idx + 1}
                          </span>
                          <img src={m.backdrop || m.poster} alt={m.title} className="w-16 h-10 rounded object-cover bg-zinc-800 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{m.title}</p>
                            <p className="text-xs text-zinc-400">
                              {m.year} • {m.language} • {m.genre} • {m.rating} ★
                              {m.isFree ? ' • FREE' : ' • PRO'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveMovie(idx, -1)}
                            className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 text-zinc-200 text-xs font-bold"
                            title="Move Up"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            disabled={idx === movies.length - 1}
                            onClick={() => handleMoveMovie(idx, 1)}
                            className="px-2 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30 text-zinc-200 text-xs font-bold"
                            title="Move Down"
                          >
                            ↓
                          </button>
                          <button onClick={() => { setForm({ ...emptyForm, ...m }); setEditingId(m.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }} className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200"><Edit2 className="w-4 h-4" /></button>
                          <button onClick={() => handleDeleteMovie(m.id)} className="p-2 rounded-lg bg-zinc-800 hover:bg-red-900 text-red-400"><Trash2 className="w-4 h-4" /></button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 2: SUBSCRIPTIONS */}
              {adminTab === 'subscriptions' && (
                <div className="space-y-6">
                  {/* Manual Activate Subscription */}
                  <div className="bg-zinc-950 border border-amber-500/30 rounded-2xl p-4 sm:p-5 space-y-3">
                    <div>
                      <h2 className="text-base font-bold text-amber-400">Manual Activate Subscription</h2>
                      <p className="text-xs text-zinc-400">
                        Forgot to submit UTR? Enter the user&apos;s registered Email (or UID) to activate their plan directly.
                      </p>
                    </div>
                    <form onSubmit={handleManualActivateSub} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        required
                        value={manualSubEmail}
                        onChange={(e) => setManualSubEmail(e.target.value)}
                        placeholder="User Email or UID"
                        className="sm:col-span-5 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white outline-none focus:border-amber-400"
                      />
                      <input
                        type="number"
                        min="1"
                        required
                        value={manualSubDays}
                        onChange={(e) => setManualSubDays(e.target.value)}
                        placeholder="Days"
                        title="Subscription Days"
                        className="sm:col-span-2 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white outline-none focus:border-amber-400"
                      />
                      <input
                        type="text"
                        value={manualSubNote}
                        onChange={(e) => setManualSubNote(e.target.value)}
                        placeholder="UTR / Note (Optional)"
                        className="sm:col-span-3 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white outline-none focus:border-amber-400"
                      />
                      <button
                        type="submit"
                        disabled={manualSubLoading}
                        className="sm:col-span-2 px-3 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-black text-xs font-bold transition"
                      >
                        {manualSubLoading ? 'Activating...' : 'Activate'}
                      </button>
                    </form>
                    {manualSubMsg && (
                      <p className={`text-xs font-semibold ${manualSubMsg.startsWith('Activated') ? 'text-emerald-400' : 'text-red-400'}`}>
                        {manualSubMsg}
                      </p>
                    )}
                  </div>

                  {/* Pending / Rejected Requests */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden divide-y divide-zinc-900">
                    <div className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <h2 className="text-base font-bold text-white">Pending / Rejected Requests (₹{MONTHLY_PLAN_PRICE}/mo)</h2>
                        <p className="text-xs text-zinc-400">Verify UTR in your UPI app before approving 30-day access.</p>
                      </div>
                      <button
                        type="button"
                        onClick={loadSubRequests}
                        className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-200 flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingSubRequests ? 'animate-spin' : ''}`} /> Refresh
                      </button>
                    </div>
                    {subRequests.filter((r) => r.status !== 'approved').length === 0 ? (
                      <div className="p-4 text-xs text-zinc-400">No pending or rejected subscription requests.</div>
                    ) : (
                      subRequests
                        .filter((r) => r.status !== 'approved')
                        .map((req) => (
                          <div key={req.docId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-sm font-semibold text-white truncate">
                                {req.userName || 'User'} <span className="text-xs text-zinc-400 font-normal">({req.userEmail || req.uid})</span>
                              </p>
                              <p className="text-xs text-zinc-400 break-all">
                                ₹{req.amount} ({MONTHLY_PLAN_DAYS}d) • UTR: <span className="font-mono text-amber-300">{req.utrRef || '—'}</span>
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className={`px-2 py-1 rounded text-[11px] font-bold uppercase ${req.status === 'rejected' ? 'bg-red-500/20 text-red-300' : 'bg-amber-500/20 text-amber-300'}`}>
                                {req.status}
                              </span>
                              <button type="button" onClick={() => handleReviewSub(req, 'approved')} className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold">
                                Approve (30d)
                              </button>
                              {req.status !== 'rejected' && (
                                <button type="button" onClick={() => handleReviewSub(req, 'rejected')} className="px-3 py-1.5 rounded-lg bg-red-900/70 hover:bg-red-800 text-red-200 text-xs font-bold">
                                  Reject
                                </button>
                              )}
                            </div>
                          </div>
                        ))
                    )}
                  </div>

                  {/* Active Subscribers */}
                  <div className="bg-zinc-950 border border-emerald-500/30 rounded-2xl overflow-hidden divide-y divide-zinc-900">
                    <div className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <h2 className="text-base font-bold text-emerald-400">
                          Active Subscribers ({subRequests.filter((r) => r.status === 'approved' && getSubRemainingDays(r.expiry) > 0).length})
                        </h2>
                        <p className="text-xs text-zinc-400">Users with active ₹{MONTHLY_PLAN_PRICE}/mo plans. Edit days left anytime.</p>
                      </div>
                    </div>
                    {subRequests.filter((r) => r.status === 'approved' && getSubRemainingDays(r.expiry) > 0).length === 0 ? (
                      <div className="p-4 text-xs text-zinc-400">No active subscribers yet.</div>
                    ) : (
                      subRequests
                        .filter((r) => r.status === 'approved' && getSubRemainingDays(r.expiry) > 0)
                        .map((req) => {
                          const daysLeft = getSubRemainingDays(req.expiry);
                          const inputVal = editSubDaysMap[req.docId] ?? String(daysLeft);
                          return (
                            <div key={req.docId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="space-y-0.5 min-w-0">
                                <p className="text-sm font-semibold text-white truncate">
                                  {req.userName || 'User'} <span className="text-xs text-zinc-400 font-normal">({req.userEmail || req.uid})</span>
                                </p>
                                <p className="text-xs text-zinc-400 break-all">
                                  ₹{req.amount} • UTR: <span className="font-mono text-zinc-300">{req.utrRef || '—'}</span> •{' '}
                                  <span className="text-emerald-400 font-semibold">{daysLeft}d left</span> (Expires {formatDate(req.expiry)})
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <input
                                  type="number"
                                  min="0"
                                  value={inputVal}
                                  onChange={(e) =>
                                    setEditSubDaysMap((prev) => ({ ...prev, [req.docId]: e.target.value }))
                                  }
                                  className="w-16 px-2 py-1 rounded-lg bg-zinc-900 border border-zinc-700 text-xs text-white text-center outline-none focus:border-emerald-400"
                                  title="Set remaining days"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleReviewSub(req, 'approved', Number(inputVal))}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold"
                                >
                                  Save Days
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReviewSub(req, 'rejected')}
                                  className="px-3 py-1.5 rounded-lg bg-red-900/70 hover:bg-red-800 text-red-200 text-xs font-bold"
                                >
                                  Revoke
                                </button>
                              </div>
                            </div>
                          );
                        })
                    )}
                  </div>

                  {/* Expired Subscriptions */}
                  <div className="bg-zinc-950 border border-amber-500/30 rounded-2xl overflow-hidden divide-y divide-zinc-900">
                    <div className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <h2 className="text-base font-bold text-amber-400">
                          Expired Subscriptions ({subRequests.filter((r) => r.status === 'approved' && getSubRemainingDays(r.expiry) <= 0).length})
                        </h2>
                        <p className="text-xs text-zinc-400">Users whose plan has expired. Renew for 30 days or remove.</p>
                      </div>
                    </div>
                    {subRequests.filter((r) => r.status === 'approved' && getSubRemainingDays(r.expiry) <= 0).length === 0 ? (
                      <div className="p-4 text-xs text-zinc-400">No expired subscriptions.</div>
                    ) : (
                      subRequests
                        .filter((r) => r.status === 'approved' && getSubRemainingDays(r.expiry) <= 0)
                        .map((req) => (
                          <div key={req.docId} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-sm font-semibold text-white truncate">
                                {req.userName || 'User'} <span className="text-xs text-zinc-400 font-normal">({req.userEmail || req.uid})</span>
                              </p>
                              <p className="text-xs text-zinc-400 break-all">
                                ₹{req.amount} • UTR: <span className="font-mono text-zinc-300">{req.utrRef || '—'}</span> •{' '}
                                <span className="text-red-400 font-semibold">Expired</span> ({formatDate(req.expiry)})
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleReviewSub(req, 'approved', MONTHLY_PLAN_DAYS)}
                                className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold"
                              >
                                Renew (30d)
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReviewSub(req, 'rejected')}
                                className="px-3 py-1.5 rounded-lg bg-red-900/70 hover:bg-red-800 text-red-200 text-xs font-bold"
                              >
                                Remove
                              </button>
                            </div>
                          </div>
                        ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: CHAT */}
              {adminTab === 'chat' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-zinc-950 border border-zinc-800 rounded-2xl overflow-hidden min-h-[460px]">
                  <div className="border-r border-zinc-800 divide-y divide-zinc-900 overflow-y-auto max-h-[520px]">
                    <div className="p-3.5 text-xs font-bold text-zinc-300 bg-zinc-900/60">
                      User Chats ({adminChatThreads.length})
                    </div>
                    {adminChatThreads.length === 0 ? (
                      <div className="p-4 text-xs text-zinc-500">No chat messages yet.</div>
                    ) : (
                      adminChatThreads.map((t) => (
                        <button
                          key={t.uid}
                          type="button"
                          onClick={() => setSelectedChatUid(t.uid)}
                          className={`w-full text-left p-3.5 transition ${
                            selectedChatUid === t.uid ? 'bg-[#E50914]/15 border-l-2 border-[#E50914]' : 'hover:bg-white/5'
                          }`}
                        >
                          <p className="text-sm font-semibold text-white truncate">{safeText(t.userName)}</p>
                          <p className="text-[11px] text-zinc-400 truncate">{safeText(t.userEmail || t.uid)}</p>
                          <p className="text-[11px] text-zinc-300 truncate mt-1">{safeText(t.lastMessage)}</p>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="md:col-span-2 flex flex-col justify-between min-h-[420px]">
                    <div className="p-3.5 border-b border-zinc-800 bg-zinc-900/40">
                      <p className="text-sm font-bold text-white">
                        {selectedChatUid
                          ? safeText(adminChatThreads.find((t) => t.uid === selectedChatUid)?.userName || selectedChatUid)
                          : 'Select a user thread'}
                      </p>
                    </div>
                    <div className="flex-1 p-4 space-y-2.5 overflow-y-auto max-h-[360px]">
                      {!selectedChatUid ? (
                        <p className="text-xs text-zinc-500">Choose a conversation on the left to reply.</p>
                      ) : adminChatMessages.length === 0 ? (
                        <p className="text-xs text-zinc-500">No messages in this thread yet.</p>
                      ) : (
                        adminChatMessages.map((m) => (
                          <div
                            key={m.id}
                            className={`flex ${m.sender === 'admin' ? 'justify-end' : 'justify-start'}`}
                          >
                            <div
                              className={`max-w-[78%] px-3.5 py-2 rounded-2xl text-xs ${
                                m.sender === 'admin'
                                  ? 'bg-[#E50914] text-white rounded-br-sm'
                                  : 'bg-zinc-800 text-zinc-100 rounded-bl-sm'
                              }`}
                            >
                              {safeText(m.text)}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                    <form onSubmit={handleSendAdminChat} className="p-3 border-t border-zinc-800 flex gap-2">
                      <input
                        type="text"
                        value={adminChatInput}
                        onChange={(e) => setAdminChatInput(e.target.value)}
                        placeholder="Type reply to user..."
                        className="flex-1 px-3.5 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white outline-none focus:border-[#E50914]"
                      />
                      <button
                        type="submit"
                        disabled={!selectedChatUid}
                        className="px-4 py-2 rounded-xl bg-[#E50914] hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold"
                      >
                        Send
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {/* TAB 4: SETTINGS */}
              {adminTab === 'settings' && (
                <div className="space-y-6">
                  {/* Offer Price Manager */}
                  <div className="bg-zinc-950 border border-amber-500/30 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-amber-400">Special Offer Price (Monthly Plan)</h3>
                        <p className="text-xs text-zinc-400">
                          Temporarily discount the ₹{MONTHLY_PLAN_PRICE}/mo plan for all users with a custom label.
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={offerEnabled}
                          onChange={(e) => setOfferEnabled(e.target.checked)}
                          className="accent-amber-400"
                        />
                        {offerEnabled ? 'Offer ON' : 'Offer OFF'}
                      </label>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <input
                        type="number"
                        min="1"
                        max={MONTHLY_PLAN_PRICE - 1}
                        value={offerPrice}
                        onChange={(e) => setOfferPrice(e.target.value)}
                        placeholder="Offer Price (₹)"
                        className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-amber-300 font-bold outline-none focus:border-amber-400"
                      />
                      <input
                        type="text"
                        value={offerComment}
                        onChange={(e) => setOfferComment(e.target.value)}
                        placeholder="Offer Comment (e.g. Sankranthi Special Offer)"
                        className="sm:col-span-2 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-amber-400"
                      />
                      <input
                        type="date"
                        value={offerValidUntil}
                        onChange={(e) => setOfferValidUntil(e.target.value)}
                        aria-label="Offer Valid Until"
                        title="Offer Valid Until"
                        className="px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-amber-400"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] text-zinc-400">
                        Preview: {isOfferLive && <span className="line-through mr-1">₹{MONTHLY_PLAN_PRICE}</span>}
                        <span className="text-emerald-400 font-bold">₹{activePlanPrice}/mo</span>
                        {isOfferLive && offerComment ? ` • ${offerComment}` : ''}
                        {offerValidUntil
                          ? isOfferExpired
                            ? ` • Expired (${formatDate(new Date(`${offerValidUntil}T23:59:59`).getTime())})`
                            : ` • Valid until ${formatDate(new Date(`${offerValidUntil}T23:59:59`).getTime())}`
                          : ''}
                      </p>
                      <button
                        type="button"
                        onClick={handleSaveAdminSettings}
                        className="px-3.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold transition"
                      >
                        Save Offer to Firebase
                      </button>
                    </div>
                    {saveSettingsMsg && <p className="text-xs text-emerald-400 font-semibold">{saveSettingsMsg}</p>}
                  </div>

                  {/* Home Scrolling Banner */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-white">Home Scrolling Banner (Real-time)</h3>
                        <p className="text-xs text-zinc-400">Displays a sleek scrolling announcement strip below the header.</p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bannerEnabled}
                          onChange={(e) => setBannerEnabled(e.target.checked)}
                          className="accent-[#E50914]"
                        />
                        {bannerEnabled ? 'Banner ON' : 'Banner OFF'}
                      </label>
                    </div>
                    <input
                      type="text"
                      value={bannerText}
                      onChange={(e) => setBannerText(e.target.value)}
                      placeholder="e.g. Welcome to CinePlay! New Telugu movies added every Friday!"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-[#E50914]"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveAdminSettings}
                        className="px-3.5 py-1.5 rounded-lg bg-[#E50914] hover:bg-red-700 text-white text-xs font-bold transition"
                      >
                        Save Banner to Firebase
                      </button>
                    </div>
                  </div>

                  {/* Special Occasion Image Banner */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-white">Special Occasion Image Banner (Replaces Hero)</h3>
                        <p className="text-xs text-zinc-400">Shows a festival/offer banner image in place of the featured movie hero.</p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={imageBannerEnabled}
                          onChange={(e) => setImageBannerEnabled(e.target.checked)}
                          className="accent-[#E50914]"
                        />
                        {imageBannerEnabled ? 'Image Banner ON' : 'Image Banner OFF'}
                      </label>
                    </div>
                    <input
                      type="url"
                      value={imageBannerUrl}
                      onChange={(e) => setImageBannerUrl(e.target.value)}
                      placeholder="Image URL (https://...)"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-[#E50914]"
                    />
                    <input
                      type="url"
                      value={imageBannerLink}
                      onChange={(e) => setImageBannerLink(e.target.value)}
                      placeholder="Optional Click Link URL (https://...)"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-[#E50914]"
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveAdminSettings}
                        className="px-3.5 py-1.5 rounded-lg bg-[#E50914] hover:bg-red-700 text-white text-xs font-bold transition"
                      >
                        Save Image Banner to Firebase
                      </button>
                    </div>
                  </div>

                  {/* Netflix-style Recently Added Default Badge */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div>
                      <h3 className="text-sm font-bold text-white">Recently Added Poster Badge (Real-time)</h3>
                      <p className="text-xs text-zinc-400">
                        Default Netflix-style red ribbon text shown on movies with Recently Added enabled.
                      </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={recentBadgeDefault}
                        onChange={(e) => setRecentBadgeDefault(e.target.value)}
                        placeholder="Recently Added"
                        className="flex-1 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-[#E50914]"
                      />
                      <button
                        type="button"
                        onClick={handleSaveAdminSettings}
                        className="px-3.5 py-2 rounded-lg bg-[#E50914] hover:bg-red-700 text-white text-xs font-bold transition shrink-0"
                      >
                        Save Badge to Firebase
                      </button>
                    </div>
                  </div>

                  {/* Admin Chat ON/OFF Toggle */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-white">User ↔ Admin Chat (Real-time)</h3>
                        <p className="text-xs text-zinc-400">
                          Turn ON or OFF the floating Chat with Admin button for users.
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
                        <input
                          type="checkbox"
                          checked={chatEnabled}
                          onChange={(e) => setChatEnabled(e.target.checked)}
                          className="accent-[#E50914]"
                        />
                        {chatEnabled ? 'Chat ON' : 'Chat OFF'}
                      </label>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveAdminSettings}
                        className="px-3.5 py-1.5 rounded-lg bg-[#E50914] hover:bg-red-700 text-white text-xs font-bold transition"
                      >
                        Save Chat Setting to Firebase
                      </button>
                    </div>
                  </div>

                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-semibold text-[#E50914] flex items-center gap-1.5">
                        <LinkIcon className="w-3.5 h-3.5" /> Optional Cloudflare Worker Streaming Proxy URL
                      </label>
                      <button
                        type="button"
                        onClick={handleSaveAdminSettings}
                        className="px-3 py-1 rounded-lg bg-[#E50914]/20 hover:bg-[#E50914]/30 text-[#E50914] text-xs font-semibold transition"
                      >
                        Save to Firebase
                      </button>
                    </div>
                    <input
                      type="url"
                      value={proxyUrl}
                      onChange={(e) => setProxyUrl(e.target.value)}
                      placeholder="https://your-worker.your-subdomain.workers.dev"
                      className="w-full px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white outline-none focus:border-[#E50914]"
                    />
                    {saveSettingsMsg && <p className="text-xs text-emerald-400 font-medium">{saveSettingsMsg}</p>}
                  </div>

                  {/* Promo Codes Manager */}
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-4">
                    <div>
                      <h3 className="text-sm font-bold text-white">Promo Codes (Firebase Synced)</h3>
                      <p className="text-xs text-zinc-400">Create discount codes for the ₹{MONTHLY_PLAN_PRICE}/mo plan (e.g. ₹50 off → pay ₹49, or ₹99 off → 100% Free).</p>
                    </div>
                    <form onSubmit={handleAddPromoCode} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        required
                        placeholder="Code (e.g. SAVE50 or FREE99)"
                        value={newPromoCode}
                        onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                        className="flex-1 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white uppercase outline-none focus:border-amber-400"
                      />
                      <input
                        type="number"
                        required
                        min="1"
                        max={MONTHLY_PLAN_PRICE}
                        placeholder="Discount ₹"
                        value={newPromoDiscount}
                        onChange={(e) => setNewPromoDiscount(e.target.value)}
                        className="w-full sm:w-28 px-3 py-2 rounded-lg bg-zinc-900 border border-zinc-800 text-xs text-white outline-none focus:border-amber-400"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-black text-xs font-bold transition"
                      >
                        Add Code
                      </button>
                    </form>
                    {promoSaveMsg && <p className="text-xs text-emerald-400 font-semibold">{promoSaveMsg}</p>}
                    <div className="divide-y divide-zinc-900 border border-zinc-900 rounded-lg overflow-hidden">
                      {promoCodes.length === 0 ? (
                        <div className="p-3 text-xs text-zinc-400">No promo codes added yet.</div>
                      ) : (
                        promoCodes.map((p) => (
                          <div key={p.code} className="p-3 flex items-center justify-between gap-3">
                            <div>
                              <span className="font-mono text-sm font-bold text-amber-400">{p.code}</span>
                              <span className="text-xs text-zinc-400 ml-2">
                                {p.discount >= MONTHLY_PLAN_PRICE
                                  ? `₹${MONTHLY_PLAN_PRICE} off (100% FREE)`
                                  : `₹${p.discount} off → pay ₹${MONTHLY_PLAN_PRICE - p.discount}`}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleDeletePromoCode(p.code)}
                              className="p-1.5 rounded-lg bg-zinc-900 hover:bg-red-900 text-red-400 transition"
                              title="Delete Promo Code"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      )}

      {/* ==================== MODALS ==================== */}
      {selectedMovie && (
        <MovieDetailsModal
          key={selectedMovie.id}
          movie={selectedMovie}
          allMovies={activeMovies}
          currentUser={currentUser}
          isSubscribed={isSubscribed}
          subStatus={subStatus}
          activePlanPrice={activePlanPrice}
          onOpenSubscribe={() => { setSelectedMovie(null); setShowSubModal(true); }}
          onSelectMovie={setSelectedMovie}
          onClose={() => setSelectedMovie(null)}
          onPlay={(movie, ep) => { setSelectedMovie(null); setPlayingData({ movie, episode: ep }); }}
        />
      )}
      <SubscriptionModal
        isOpen={showSubModal}
        onClose={() => setShowSubModal(false)}
        currentUser={currentUser}
        subStatus={subStatus}
        subDaysLeft={subDaysLeft}
        subExpiry={subExpiry}
        promoCodes={promoCodes}
        basePlanPrice={activePlanPrice}
        offerActive={isOfferLive}
        offerLabel={offerComment}
        offerValidUntil={offerValidUntil}
        onSubmitUtr={handleSubmitSubUtr}
        onActivateFreePromo={handleActivateFreePromo}
      />
      {playingData && (
        <VideoPlayerModal
          movie={playingData.movie}
          initialEpisode={playingData.episode}
          proxyUrl={proxyUrl}
          currentUser={currentUser}
          onClose={() => setPlayingData(null)}
        />
      )}
      {showAuthModal && (
        <AuthModal
          initialMode={authModalMode}
          onClose={() => setShowAuthModal(false)}
          onAuthSuccess={(user) => {
            setFbUser(getSavedSession());
            setCurrentUser(user);
            setShowAuthModal(false);
          }}
        />
      )}
      {showTestPinModal && (
        <div
          onClick={() => setShowTestPinModal(false)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              if (testPinInput === ADMIN_PIN) {
                setTestUnlocked(true);
                setShowTestPinModal(false);
                setTestPinError('');
              } else {
                setTestPinError('Invalid PIN.');
              }
            }}
            className="w-full max-w-sm bg-[#181818] border border-zinc-800 rounded-2xl p-6 text-center space-y-4 shadow-2xl"
          >
            <Shield className="w-9 h-9 text-amber-400 mx-auto" />
            <h2 className="text-lg font-bold text-white">Test User Interface</h2>
            <p className="text-xs text-zinc-400">Enter PIN to preview Home without login</p>
            <input
              type="password"
              value={testPinInput}
              onChange={(e) => setTestPinInput(e.target.value)}
              placeholder="Enter PIN"
              autoFocus
              className="w-full px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-700 text-center text-white tracking-widest outline-none focus:border-amber-400"
            />
            {testPinError && <p className="text-xs text-red-400">{testPinError}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowTestPinModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white text-sm font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-black text-sm font-bold"
              >
                Unlock
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ==================== FLOATING USER ↔ ADMIN CHAT WIDGET ==================== */}
      {view === 'home' && currentUser && chatEnabled && !playingData && (
        <div className="fixed bottom-5 right-5 z-40">
          {chatOpen ? (
            <div className="w-80 sm:w-96 bg-[#181818] border border-zinc-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
              <div className="px-4 py-3 bg-[#E50914] text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" />
                  <span className="text-sm font-bold">Chat with Admin</span>
                </div>
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  className="p-1 rounded-full hover:bg-white/20 transition"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="h-64 p-3.5 space-y-2 overflow-y-auto bg-[#111113]">
                {userChatMessages.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center mt-10">
                    Hi {safeText(currentUser.name || 'there')}! Send a message to CinePlay Admin.
                  </p>
                ) : (
                  userChatMessages.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] px-3 py-2 rounded-2xl text-xs ${
                          m.sender === 'user'
                            ? 'bg-[#E50914] text-white rounded-br-sm'
                            : 'bg-zinc-800 text-zinc-100 rounded-bl-sm'
                        }`}
                      >
                        {safeText(m.text)}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendUserChat} className="p-2.5 border-t border-zinc-800 flex gap-2 bg-[#181818]">
                <input
                  type="text"
                  value={userChatInput}
                  onChange={(e) => setUserChatInput(e.target.value)}
                  placeholder="Type your message..."
                  className="flex-1 px-3 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-xs text-white outline-none focus:border-[#E50914]"
                />
                <button
                  type="submit"
                  className="px-3.5 py-2 rounded-xl bg-[#E50914] hover:bg-red-700 text-white text-xs font-bold"
                >
                  Send
                </button>
              </form>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setChatOpen(true)}
              className="px-4 py-3 rounded-full bg-[#E50914] hover:bg-red-700 text-white text-xs sm:text-sm font-bold shadow-2xl flex items-center gap-2 transition"
            >
              <MessageCircle className="w-4 h-4" /> Chat with Admin
            </button>
          )}
        </div>
      )}
    </div>
  );
}
