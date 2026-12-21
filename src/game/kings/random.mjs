// У каждого решения свой ключ. Просмотр экрана и повтор ходов не меняют результат.
export function pick(seed,items) {
  let hash = seed >>> 0;
  hash = Math.imul(hash ^ (hash >>> 16), 0x21f0aaad);
  hash = Math.imul(hash ^ (hash >>> 15), 0x735a2d97);
  const roll = (hash ^ (hash >>> 15)) >>> 0;
  return items[Math.floor(roll / 2**32 * items.length)];
}
