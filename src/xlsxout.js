/* xlsxout.js — 1학기 양식(템플릿)에 수합 데이터를 끼워 넣어 .xlsx 를 만든다. 외부 라이브러리 없음. */
(function (root) {
  'use strict';

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    return new Uint8Array(Buffer.from(str, 'utf8'));
  }

  function b64ToBytes(b64) {
    if (typeof atob === 'function') {
      var bin = atob(b64), out = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }

  // XML 1.0 에 쓸 수 없는 제어문자를 지우고 이스케이프
  function xmlEsc(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function dosDateTime(d) {
    var time = ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() >> 1) & 31);
    var date = (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31);
    return { time: time & 0xFFFF, date: date & 0xFFFF };
  }

  // entries: [{name, method(0|8), crc, csize, usize, data:Uint8Array}]
  function buildZip(entries, when) {
    var dt = dosDateTime(when || new Date());
    var parts = [], central = [], offset = 0;
    function u16(v) { return [v & 255, (v >>> 8) & 255]; }
    function u32(v) { return [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255]; }
    entries.forEach(function (e) {
      var nameBytes = utf8(e.name);
      var flags = 0x0800; // 파일명 UTF-8
      var local = [].concat(u32(0x04034b50), u16(20), u16(flags), u16(e.method), u16(dt.time), u16(dt.date),
        u32(e.crc), u32(e.csize), u32(e.usize), u16(nameBytes.length), u16(0));
      var lh = new Uint8Array(local.length + nameBytes.length);
      lh.set(local, 0); lh.set(nameBytes, local.length);
      parts.push(lh, e.data);
      var cen = [].concat(u32(0x02014b50), u16(20), u16(20), u16(flags), u16(e.method), u16(dt.time), u16(dt.date),
        u32(e.crc), u32(e.csize), u32(e.usize), u16(nameBytes.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset));
      var ch = new Uint8Array(cen.length + nameBytes.length);
      ch.set(cen, 0); ch.set(nameBytes, cen.length);
      central.push(ch);
      offset += lh.length + e.data.length;
    });
    var cdSize = central.reduce(function (a, b) { return a + b.length; }, 0);
    var eocd = new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(entries.length), u16(entries.length), u32(cdSize), u32(offset), u16(0)));
    var total = offset + cdSize + eocd.length;
    var out = new Uint8Array(total), p = 0;
    parts.concat(central, [eocd]).forEach(function (b) { out.set(b, p); p += b.length; });
    return out;
  }

  function storedEntry(name, text) {
    var data = utf8(text);
    return { name: name, method: 0, crc: crc32(data), csize: data.length, usize: data.length, data: data };
  }

  function byteFormula(r) {
    return 'IF(E' + r + '="","",(LEN(E' + r + ')-(LEN(E' + r + ')*2-LENB(E' + r + ')))*3+(LEN(E' + r + ')*2-LENB(E' + r + '))+2)';
  }

  // 맑은 고딕 11pt, E열 너비 기준으로 줄 수를 어림해 행 높이를 정한다(템플릿이 기본 행 높이를 고정해 두어 자동 맞춤이 되지 않음).
  function estimateRowHeight(text, cfg) {
    var perLine = (cfg && cfg.unitsPerLine) || 64; // 한글 2, 영문·숫자·공백 1 로 센 한 줄 폭(엑셀 자동 맞춤 결과에 맞춰 보정)
    var lineH = (cfg && cfg.lineHeight) || 17.4;
    var units = 0, lines = 1;
    var s = String(text || '');
    for (var i = 0; i < s.length; i++) {
      var ch = s.charCodeAt(i);
      if (ch === 10) { lines++; units = 0; continue; }
      var w = ch > 0x7F ? 2 : 1;
      if (units + w > perLine) { lines++; units = w; } else units += w;
    }
    var h = Math.max(17.25, Math.round((lines * lineH + 1) * 100) / 100);
    return Math.min(h, 409); // 엑셀 행 높이 상한
  }

  function numOrStrCell(ref, style, v) {
    if (v === '' || v == null) return '<c r="' + ref + '" s="' + style + '"/>';
    if (typeof v === 'number' && isFinite(v)) return '<c r="' + ref + '" s="' + style + '"><v>' + v + '</v></c>';
    return '<c r="' + ref + '" s="' + style + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(v) + '</t></is></c>';
  }

  function sheetXml(tpl, rows, opt) {
    var S = tpl.styles, out = [tpl.sheetHead], r = tpl.firstRow;
    rows.forEach(function (d) {
      var ht = estimateRowHeight(d.text, tpl.rowHeight);
      out.push('<row r="' + r + '" spans="1:26" ht="' + ht + '" customHeight="1">' +
        numOrStrCell('A' + r, S.A, d.grade) + numOrStrCell('B' + r, S.B, d.cls) + numOrStrCell('C' + r, S.C, d.num) +
        numOrStrCell('D' + r, S.D, d.name) + numOrStrCell('E' + r, S.E, d.text) +
        '<c r="F' + r + '" s="' + S.F + '"><f>' + byteFormula(r) + '</f></c></row>');
      r++;
    });
    var blanks = (opt && opt.blankRows != null) ? opt.blankRows : 15;
    for (var i = 0; i < blanks; i++, r++) {
      out.push('<row r="' + r + '" spans="1:26" ht="17.25" customHeight="1"><c r="A' + r + '" s="' + S.A + '"/><c r="B' + r + '" s="' + S.B + '"/><c r="C' + r + '" s="' + S.C + '"/><c r="D' + r + '" s="' + S.D + '"/><c r="E' + r + '" s="' + S.E + '"/><c r="F' + r + '" s="' + S.F + '"><f>' + byteFormula(r) + '</f></c></row>');
    }
    out.push(tpl.sheetTail);
    return out.join('');
  }

  /**
   * tpl  : 빌드 때 심어 둔 템플릿 { entries:[{name,method,crc,csize,usize,b64}], sheetPath, sheetHead, sheetTail, sstPath, sstXml, styles, firstRow }
   * meta : { owner, period, count, note }
   * rows : [{ grade, cls, num, name, text }]
   */
  function buildXlsx(tpl, meta, rows, opt) {
    var sst = tpl.sstXml
      .replace('@@OWNER@@', xmlEsc(meta.owner)).replace('@@PERIOD@@', xmlEsc(meta.period))
      .replace('@@COUNT@@', xmlEsc(meta.count)).replace('@@NOTE@@', xmlEsc(meta.note));
    var sheet = sheetXml(tpl, rows, opt);
    var entries = tpl.entries.map(function (e) {
      if (e.name === tpl.sheetPath) return storedEntry(e.name, sheet);
      if (e.name === tpl.sstPath) return storedEntry(e.name, sst);
      return { name: e.name, method: e.method, crc: e.crc, csize: e.csize, usize: e.usize, data: b64ToBytes(e.b64) };
    });
    return buildZip(entries, opt && opt.when);
  }

  var api = { buildXlsx: buildXlsx, buildZip: buildZip, crc32: crc32, xmlEsc: xmlEsc, estimateRowHeight: estimateRowHeight, utf8: utf8 };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.XlsxOut = api;
})(typeof self !== 'undefined' ? self : this);
