export function personInitials(name) {
  return name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0] || '').join('');
}

export function fallbackPhoto(name) {
  const initials = personInitials(name).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#3e5863"/><text x="32" y="39" text-anchor="middle" fill="white" font-family="sans-serif" font-size="22">${initials}</text></svg>`);
}
