export function cookieOptions(config, extras = {}) {
  return {
    httpOnly: true,
    secure: config.cookies.secure,
    sameSite: config.cookies.sameSite,
    path: '/',
    ...extras,
  };
}

export function setAuthCookies(res, config, session) {
  res.cookie(config.cookies.access, session.accessToken, {
    ...cookieOptions(config),
    maxAge: config.tokens.accessTtlSeconds * 1000,
  });
  res.cookie(config.cookies.refresh, session.refreshToken, {
    ...cookieOptions(config),
    maxAge: config.tokens.refreshTtlSeconds * 1000,
  });
}

export function clearAuthCookies(res, config) {
  res.clearCookie(config.cookies.access, cookieOptions(config));
  res.clearCookie(config.cookies.refresh, cookieOptions(config));
}

export function readAccessToken(req, config) {
  const header = req.get('authorization');
  if (header?.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return req.cookies?.[config.cookies.access] || null;
}

export function readRefreshToken(req, config) {
  return req.cookies?.[config.cookies.refresh] || req.body?.refreshToken || null;
}
