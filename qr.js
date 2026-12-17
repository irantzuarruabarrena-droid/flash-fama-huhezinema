/* ==========================================================================
   QR KODEEN SORTZAILE LOKALA (MENDETASUNIK GABEKOA · OFFLINE PREST)
   QR Code Model 2 · Byte modua · ECC L (1.–8. bertsioak)
   ========================================================================== */

(function (global) {
  // GF(256) taulak (polinomioa: 0x11d)
  const EXP = new Array(512);
  const LOG = new Array(256);
  (function initGalois() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
      EXP[i] = EXP[i - 255];
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(ecLen) {
    let poly = [1];
    for (let i = 0; i < ecLen; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEc(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Array(ecLen).fill(0);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.shift();
      res.push(0);
      if (factor !== 0) {
        for (let j = 0; j < ecLen; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  // ECC Level L taula (1.–8. bertsioak): [dataCodewords, ecPerBlock, blocks]
  // 1-6: bloke 1; 7-8: 2 bloke
  const VERSIONS_L = {
    1: { totalData: 19, ecPerBlock: 7, blocks: [19], align: [] },
    2: { totalData: 34, ecPerBlock: 10, blocks: [34], align: [6, 18] },
    3: { totalData: 55, ecPerBlock: 15, blocks: [55], align: [6, 22] },
    4: { totalData: 80, ecPerBlock: 20, blocks: [80], align: [6, 26] },
    5: { totalData: 108, ecPerBlock: 26, blocks: [108], align: [6, 30] },
    6: { totalData: 136, ecPerBlock: 18, blocks: [68, 68], align: [6, 34] },
    7: { totalData: 156, ecPerBlock: 20, blocks: [78, 78], align: [6, 22, 38] },
    8: { totalData: 194, ecPerBlock: 24, blocks: [97, 97], align: [6, 24, 42] },
  };

  function encodeUtf8Bytes(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    const out = [];
    for (let i = 0; i < str.length; i++) {
      out.push(str.charCodeAt(i) & 0xff);
    }
    return out;
  }

  function pickVersion(byteLen) {
    for (let v = 1; v <= 8; v++) {
      const capBits = VERSIONS_L[v].totalData * 8;
      // 4 bit (mode 0100) + 8 bit (len for v<=9) + 8*byteLen
      if (12 + byteLen * 8 <= capBits) return v;
    }
    return 8;
  }

  function buildCodewords(bytes, version) {
    const spec = VERSIONS_L[version];
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) {
        bits.push((val >> i) & 1);
      }
    };

    // Byte mode (0100) + byte length (8 bits)
    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);

    const totalBits = spec.totalData * 8;
    const term = Math.min(4, totalBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataBytes = [];
    for (let i = 0; i < bits.length; i += 8) {
      let val = 0;
      for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
      dataBytes.push(val);
    }

    const padBytes = [0xec, 0x11];
    let pIdx = 0;
    while (dataBytes.length < spec.totalData) {
      dataBytes.push(padBytes[pIdx % 2]);
      pIdx++;
    }

    // Blokeak eta EC kode-hitzak sortu
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (const blockLen of spec.blocks) {
      const slice = dataBytes.slice(offset, offset + blockLen);
      offset += blockLen;
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeEc(slice, spec.ecPerBlock));
    }

    const finalBytes = [];
    const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) finalBytes.push(blk[i]);
      }
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
      for (const ec of ecBlocks) {
        if (i < ec.length) finalBytes.push(ec[i]);
      }
    }
    return finalBytes;
  }

  function createMatrix(version) {
    const size = version * 4 + 17;
    const mod = Array.from({ length: size }, () => new Array(size).fill(null));
    const isFunc = Array.from({ length: size }, () => new Array(size).fill(false));

    function setMod(r, c, val, func = true) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mod[r][c] = val ? 1 : 0;
      if (func) isFunc[r][c] = true;
    }

    function drawFinder(top, left) {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = top + r;
          const cc = left + c;
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
          const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const dark =
            inBox &&
            (r === 0 ||
              r === 6 ||
              c === 0 ||
              c === 6 ||
              (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(rr, cc, dark, true);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Lerro kronometratzaileak (timing patterns)
    for (let i = 8; i < size - 8; i++) {
      const dark = i % 2 === 0;
      if (!isFunc[6][i]) setMod(6, i, dark, true);
      if (!isFunc[i][6]) setMod(i, 6, dark, true);
    }

    // Lerrokatze-patroiak (alignment patterns)
    const alignPos = VERSIONS_L[version].align;
    for (const r of alignPos) {
      for (const c of alignPos) {
        if (isFunc[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark =
              Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setMod(r + dr, c + dc, dark, true);
          }
        }
      }
    }

    // Modulu ilun finkoa
    setMod(size - 8, 8, true, true);

    // Formatu-eremuak erreserbatu
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) setMod(8, i, false, true);
      if (!isFunc[i][8]) setMod(i, 8, false, true);
    }
    for (let i = 0; i < 8; i++) {
      if (!isFunc[8][size - 1 - i]) setMod(8, size - 1 - i, false, true);
      if (!isFunc[size - 1 - i][8]) setMod(size - 1 - i, 8, false, true);
    }

    // Bertsio-informazio eremua (version >= 7)
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) {
        rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      }
      const vBits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setMod(a, b, bit, true);
        setMod(b, a, bit, true);
      }
    }

    return { size, mod, isFunc };
  }

  function placeDataAndMask(version, codewords) {
    const { size, mod, isFunc } = createMatrix(version);
    const bits = [];
    for (const byte of codewords) {
      for (let b = 7; b >= 0; b--) bits.push((byte >> b) & 1);
    }

    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col = 5;
      for (let step = 0; step < size; step++) {
        const row = upward ? size - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = col - dc;
          if (!isFunc[row][c]) {
            const bit = bitIdx < bits.length ? bits[bitIdx++] : 0;
            mod[row][c] = bit;
          }
        }
      }
      upward = !upward;
    }

    // Maskara hoberena aukeratu (0..7)
    let bestMask = 0;
    let bestScore = Infinity;
    let bestMatrix = null;

    const maskFn = [
      (r, c) => (r + c) % 2 === 0,
      (r) => r % 2 === 0,
      (_, c) => c % 3 === 0,
      (r, c) => (r + c) % 3 === 0,
      (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
      (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
      (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
      (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
    ];

    for (let m = 0; m < 8; m++) {
      const test = mod.map((row) => row.slice());
      const fn = maskFn[m];
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!isFunc[r][c] && fn(r, c)) {
            test[r][c] ^= 1;
          }
        }
      }
      applyFormatBits(test, size, m);
      const score = scoreMatrix(test, size);
      if (score < bestScore) {
        bestScore = score;
        bestMask = m;
        bestMatrix = test;
      }
    }

    return { size, matrix: bestMatrix, mask: bestMask };
  }

  function applyFormatBits(mat, size, mask) {
    // ECC L = 01
    const data = (0b01 << 3) | mask;
    let rem = data;
    for (let i = 0; i < 10; i++) {
      rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    }
    const fmt = ((data << 10) | rem) ^ 0x5412;

    for (let i = 0; i <= 5; i++) mat[8][i] = (fmt >> i) & 1;
    mat[8][7] = (fmt >> 6) & 1;
    mat[8][8] = (fmt >> 7) & 1;
    mat[7][8] = (fmt >> 8) & 1;
    for (let i = 9; i < 15; i++) mat[14 - i][8] = (fmt >> i) & 1;

    for (let i = 0; i < 8; i++) mat[8][size - 1 - i] = (fmt >> i) & 1;
    for (let i = 8; i < 15; i++) mat[size - 15 + i][8] = (fmt >> i) & 1;
  }

  function scoreMatrix(mat, size) {
    let penalty = 0;
    for (let r = 0; r < size; r++) {
      let run = 1;
      for (let c = 1; c < size; c++) {
        if (mat[r][c] === mat[r][c - 1]) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
        }
      }
    }
    for (let c = 0; c < size; c++) {
      let run = 1;
      for (let r = 1; r < size; r++) {
        if (mat[r][c] === mat[r - 1][c]) {
          run++;
          if (run === 5) penalty += 3;
          else if (run > 5) penalty += 1;
        } else {
          run = 1;
        }
      }
    }
    return penalty;
  }

  function renderQrSvg(text, ariaLabel) {
    const bytes = encodeUtf8Bytes(String(text || ""));
    const version = pickVersion(bytes.length);
    const codewords = buildCodewords(bytes, version);
    const { size, matrix } = placeDataAndMask(version, codewords);

    const quiet = 2;
    const full = size + quiet * 2;
    let paths = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (matrix[r][c] === 1) {
          paths += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
    }

    return `
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 ${full} ${full}"
        class="qr-svg"
        role="img"
        aria-label="${String(ariaLabel || "QR kodea").replace(/"/g, "&quot;")}"
        shape-rendering="crispEdges"
      >
        <rect width="${full}" height="${full}" fill="#ffffff" />
        <path d="${paths}" fill="#050508" />
      </svg>
    `;
  }

  global.FLASH_FAMA_QR = {
    renderQrSvg,
  };
})(window);
