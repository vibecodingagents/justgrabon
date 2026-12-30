// Structural checks only. These do not replace malware scanning in an isolated scanner.
const bytes = (data: Uint8Array, at: number, values: number[]) =>
  values.every((value, i) => data[at + i] === value);

export function coverType(data: Uint8Array, mime: string): string | null {
  if (mime === "image/png" && bytes(data, 0, [137,80,78,71,13,10,26,10])) return "png";
  if (mime === "image/jpeg" && bytes(data, 0, [255,216,255])) return "jpg";
  if (mime === "image/webp" && bytes(data, 0, [82,73,70,70]) && bytes(data, 8, [87,69,66,80])) return "webp";
  return null;
}

export function safeZip(data: Uint8Array): boolean {
  if (data.length < 22 || !bytes(data, 0, [80,75,3,4])) return false;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const u16 = (p: number) => view.getUint16(p, true);
  const u32 = (p: number) => view.getUint32(p, true);
  let end = data.length - 22;
  const min = Math.max(0, end - 65535);
  while (end >= min && (!bytes(data,end,[80,75,5,6]) || end+22+u16(end+20)!==data.length)) end--;
  if (end < min || u16(end+4) || u16(end+6)) return false;
  const count=u16(end+10), size=u32(end+12), start=u32(end+16);
  if (!count || count > 2000 || count!==u16(end+8) || start+size!==end) return false;
  let p=start, expanded=0;
  const names=new Set<string>();
  for(let i=0;i<count;i++) {
    if(p+46>end || u32(p)!==0x02014b50) return false;
    const flags=u16(p+8), method=u16(p+10), zipped=u32(p+20), plain=u32(p+24);
    const n=u16(p+28), extra=u16(p+30), comment=u16(p+32), offset=u32(p+42);
    const next=p+46+n+extra+comment;
    if(!n || next>end || flags&1 || ![0,8].includes(method) || u16(p+34)) return false;
    if(offset+30>start || u32(offset)!==0x04034b50 ||
      u16(offset+6)!==flags || u16(offset+8)!==method || u16(offset+26)!==n) return false;
    const localStart=offset+30+n+u16(offset+28);
    if(localStart+zipped>start) return false;
    const filename=data.subarray(p+46,p+46+n);
    if(!filename.every((v,j)=>v===data[offset+30+j])) return false;
    let name: string;
    try { name=new TextDecoder("utf-8",{fatal:true}).decode(filename); } catch { return false; }
    const normalized=name.replaceAll("\\","/").toLowerCase();
    if(normalized.startsWith("/") || /[\x00-\x1f:]/.test(normalized) ||
      normalized.split("/").some(s=>s===".."||s===".") ||
      names.has(normalized) ||
      /\.(exe|dll|msi|com|scr|bat|cmd|ps1|vbs|vbe|hta|lnk|jar|apk|dmg|pkg|sh|app|zip|rar|7z|iso|docm|xlsm|pptm)$/i.test(normalized)) return false;
    // Unix symbolic links and other special files are not permitted.
    const kind=(u32(p+38)>>>16)&0xf000;
    if(kind && kind!==0x8000 && kind!==0x4000) return false;
    names.add(normalized);
    expanded+=plain;
    if(expanded>200_000_000 || plain>Math.max(1,zipped)*300 ||
      (method===0 && plain!==zipped)) return false;
    p=next;
  }
  return p===end;
}
export function productExtension(name: string, data: Uint8Array): string | null {
  const ext=name.toLowerCase().match(/\.([a-z0-9]{1,8})$/)?.[1];
  if(ext==="zip") return safeZip(data) ? ext : null;
  if(ext==="pdf") return bytes(data,0,[37,80,68,70,45]) ? ext : null;
  if(ext==="png"||ext==="jpg"||ext==="jpeg"||ext==="webp")
    return coverType(data, ext==="png"?"image/png":ext==="webp"?"image/webp":"image/jpeg") ? ext : null;
  if(ext==="txt"||ext==="csv"||ext==="md") {
    try {
      const decoded=new TextDecoder("utf-8",{fatal:true}).decode(data);
      return !decoded.includes("\0") ? ext : null;
    } catch { return null; }
  }
  return null;
}
export async function digest(data: ArrayBuffer): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)), b=>b.toString(16).padStart(2,"0")).join("");
}
