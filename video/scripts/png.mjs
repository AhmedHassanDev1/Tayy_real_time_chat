import fs from "node:fs"; import zlib from "node:zlib"
export function decode(file){
  const b=fs.readFileSync(file); let p=8, W,H,ct, idat=[]
  while(p<b.length){const len=b.readUInt32BE(p), type=b.toString("latin1",p+4,p+8), d=b.subarray(p+8,p+8+len)
    if(type==="IHDR"){W=d.readUInt32BE(0);H=d.readUInt32BE(4);ct=d[9]} if(type==="IDAT")idat.push(d); p+=12+len}
  const bpp=ct===6?4:ct===2?3:1, raw=zlib.inflateSync(Buffer.concat(idat)), stride=W*bpp, out=Buffer.alloc(H*stride)
  for(let y=0;y<H;y++){const f=raw[y*(stride+1)]; for(let x=0;x<stride;x++){
    const v=raw[y*(stride+1)+1+x], a=x>=bpp?out[y*stride+x-bpp]:0, u=y?out[(y-1)*stride+x]:0, c=(x>=bpp&&y)?out[(y-1)*stride+x-bpp]:0
    let r; if(f===0)r=v; else if(f===1)r=v+a; else if(f===2)r=v+u; else if(f===3)r=v+((a+u)>>1); else {const pp=a+u-c,pa=Math.abs(pp-a),pb=Math.abs(pp-u),pc=Math.abs(pp-c); r=v+(pa<=pb&&pa<=pc?a:pb<=pc?u:c)}
    out[y*stride+x]=r&255}}
  return {W,H,bpp,data:out}
}
const crcT=new Int32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c})
const crc=buf=>{let c=-1;for(const x of buf)c=crcT[(c^x)&255]^(c>>>8);return (c^-1)>>>0}
export function encode(file,W,H,rgb){ // rgb: Uint8 W*H*3
  const raw=Buffer.alloc(H*(W*3+1)); for(let y=0;y<H;y++){raw[y*(W*3+1)]=0; Buffer.from(rgb.buffer,rgb.byteOffset+y*W*3,W*3).copy(raw,y*(W*3+1)+1)}
  const chunk=(t,d)=>{const l=Buffer.alloc(4);l.writeUInt32BE(d.length);const td=Buffer.concat([Buffer.from(t),d]);const c=Buffer.alloc(4);c.writeUInt32BE(crc(td));return Buffer.concat([l,td,c])}
  const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=2
  fs.writeFileSync(file,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk("IHDR",ih),chunk("IDAT",zlib.deflateSync(raw)),chunk("IEND",Buffer.alloc(0))]))
}
