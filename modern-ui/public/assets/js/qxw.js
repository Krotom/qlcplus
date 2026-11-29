// Extracts the fixture patch from a QLC+ workspace (.qxw, plain XML).
// DOM-free on purpose so the browser (keypad) and server.js can share it.
//
//   <Fixture><Manufacturer>..</Manufacturer><Model>..</Model><Mode>..</Mode>
//            <ID>0</ID><Name>..</Name><Universe>0</Universe><Address>0</Address><Channels>8</Channels></Fixture>
//
// Universe and address are 0-based in the file. We return 1-based `n` (position by fixture ID) for keypad use.

const unescapeXml = (s) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

const tag = (block, name) => {
  const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(block);
  return m ? unescapeXml(m[1].trim()) : '';
};

/** @returns {Array<{n:number,id:number,name:string,manufacturer:string,model:string,mode:string,universe:number,address:number,channels:number}>} */
export function parseFixtures(text) {
  const out = [];
  const re = /<Fixture>([\s\S]*?)<\/Fixture>/g;
  let m;
  while ((m = re.exec(String(text)))) {
    const b = m[1];
    const id = parseInt(tag(b, 'ID'), 10);
    const channels = parseInt(tag(b, 'Channels'), 10);
    const universe = parseInt(tag(b, 'Universe'), 10);
    const address = parseInt(tag(b, 'Address'), 10);
    if ([id, channels, universe, address].some(Number.isNaN)) continue; // not a patched fixture entry
    out.push({
      id, name: tag(b, 'Name'), manufacturer: tag(b, 'Manufacturer'), model: tag(b, 'Model'), mode: tag(b, 'Mode'),
      universe, address, channels,
    });
  }
  out.sort((a, b) => a.id - b.id);
  return out.map((f, i) => ({ n: i + 1, ...f }));
}
