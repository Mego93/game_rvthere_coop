const DEFAULT_ADDRESS = '127.0.0.1';

const isIpv4 = (text: string): boolean => {
  const parts = text.split('.');
  return parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
};

const isIpv6 = (text: string): boolean => {
  if (!/^[0-9a-f:.]+$/i.test(text)) return false;
  const halves = text.split('::');
  if (halves.length > 2) return false;
  let groups = 0;
  const count = (half: string, last: boolean): boolean => {
    if (half === '') return true;
    const parts = half.split(':');
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      if (last && i === parts.length - 1 && part.includes('.')) {
        if (!isIpv4(part)) return false;
        groups += 2;
      } else if (/^[0-9a-f]{1,4}$/i.test(part)) groups += 1;
      else return false;
    }
    return true;
  };
  if (halves.length === 1) return count(text, true) && groups === 8;
  return count(halves[0]!, false) && count(halves[1]!, true) && groups <= 7;
};

export const isValidIp = (text: string): boolean => isIpv4(text) || isIpv6(text);

// The client's address: CF-Connecting-IP when it is an IP address, else a loopback placeholder.
export function clientAddress(header: string | null): string {
  const value = header?.trim() ?? '';
  return isValidIp(value) ? value : DEFAULT_ADDRESS;
}

const hextets = (half: string): number[] =>
  half === ''
    ? []
    : half.split(':').flatMap((part) => {
        if (!part.includes('.')) return [parseInt(part, 16)];
        const [a, b, c, d] = part.split('.').map(Number) as [number, number, number, number];
        return [a * 256 + b, c * 256 + d];
      });

// Who shares one count of tries: an IPv6 visitor owns a whole /64. Takes a valid address.
export function addressGroup(address: string): string {
  if (isIpv4(address)) return address;
  const [head, tail] = address.split('::') as [string, string?];
  const front = hextets(head);
  const back = hextets(tail ?? '');
  const groups = [...front, ...Array<number>(8 - front.length - back.length).fill(0), ...back];
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    return groups.slice(6).flatMap((group) => [group >> 8, group & 255]).join('.');
  }
  return groups.slice(0, 4).map((group) => group.toString(16)).join(':');
}
