/**
 * Browser-side script for /admin, inlined into the page.
 *
 * Photos are decoded and resized to two JPEGs here, in the browser, before
 * being uploaded. That keeps a 4 MB phone photo down to a couple hundred KB
 * on the wire, means the Worker never touches image codecs, and avoids
 * needing a Cloudflare Images subscription at all.
 */
export const ADMIN_JS = String.raw`
(function () {
  var MAX_FULL = 2000, MAX_FEED = 1000, Q_FULL = 0.86, Q_FEED = 0.82;

  /* ---------------- EXIF ----------------
   * Canvas re-encoding drops all metadata, so anything we want from the
   * original has to be read before resizing. We only want two things: when
   * the photo was taken, and roughly where.
   *
   * Hand-rolled rather than pulling in a library — this reads exactly four
   * tags and keeps the project dependency-free.
   */

  var TYPE_SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };

  // Maps tag id -> byte offset of its 12-byte entry, for one IFD.
  function ifdEntries(dv, base, ifdOffset, le) {
    var out = {}, p = base + ifdOffset;
    if (p + 2 > dv.byteLength) return out;
    var n = dv.getUint16(p, le);
    for (var i = 0; i < n; i++) {
      var e = p + 2 + i * 12;
      if (e + 12 > dv.byteLength) break;
      out[dv.getUint16(e, le)] = e;
    }
    return out;
  }

  function tagValue(dv, base, entry, le) {
    if (entry === undefined) return null;
    var type = dv.getUint16(entry + 2, le);
    var count = dv.getUint32(entry + 4, le);
    var size = TYPE_SIZE[type] || 1;
    var total = size * count;
    // Values longer than 4 bytes are stored elsewhere and referenced here.
    var p = total > 4 ? base + dv.getUint32(entry + 8, le) : entry + 8;
    if (p < 0 || p + total > dv.byteLength) return null;

    if (type === 2) {
      var s = '';
      for (var i = 0; i < count; i++) {
        var c = dv.getUint8(p + i);
        if (c === 0) break;
        s += String.fromCharCode(c);
      }
      return s;
    }

    var arr = [];
    for (var j = 0; j < count; j++) {
      var q = p + j * size;
      if (type === 5 || type === 10) {
        var den = dv.getUint32(q + 4, le);
        arr.push(den ? dv.getUint32(q, le) / den : 0);
      } else if (type === 3) arr.push(dv.getUint16(q, le));
      else if (type === 4) arr.push(dv.getUint32(q, le));
      else arr.push(dv.getUint8(q));
    }
    return count === 1 ? arr[0] : arr;
  }

  function dmsToDecimal(dms, ref) {
    if (!dms || dms.length < 3) return null;
    var v = dms[0] + dms[1] / 60 + dms[2] / 3600;
    if (ref === 'S' || ref === 'W') v = -v;
    return v;
  }

  function parseTiff(dv, base) {
    var out = {};
    if (base + 8 > dv.byteLength) return out;
    var le = dv.getUint16(base) === 0x4949;              // 'II' little-endian
    if (dv.getUint16(base + 2, le) !== 0x002a) return out;

    var ifd0 = ifdEntries(dv, base, dv.getUint32(base + 4, le), le);

    var exifPtr = tagValue(dv, base, ifd0[0x8769], le);
    if (exifPtr) {
      var exif = ifdEntries(dv, base, exifPtr, le);
      // DateTimeOriginal, else DateTimeDigitized.
      out.dateRaw = tagValue(dv, base, exif[0x9003], le) ||
                    tagValue(dv, base, exif[0x9004], le);
    }
    if (!out.dateRaw) out.dateRaw = tagValue(dv, base, ifd0[0x0132], le);

    var gpsPtr = tagValue(dv, base, ifd0[0x8825], le);
    if (gpsPtr) {
      var gps = ifdEntries(dv, base, gpsPtr, le);
      var lat = dmsToDecimal(tagValue(dv, base, gps[0x0002], le),
                             tagValue(dv, base, gps[0x0001], le));
      var lon = dmsToDecimal(tagValue(dv, base, gps[0x0004], le),
                             tagValue(dv, base, gps[0x0003], le));
      if (lat !== null && lon !== null &&
          isFinite(lat) && isFinite(lon) &&
          Math.abs(lat) <= 90 && Math.abs(lon) <= 180 &&
          !(lat === 0 && lon === 0)) {
        out.lat = lat;
        out.lon = lon;
      }
    }
    return out;
  }

  // EXIF lives in an APP1 segment near the start, so only the head is read.
  async function readExif(file) {
    try {
      var buf = await file.slice(0, 256 * 1024).arrayBuffer();
      var dv = new DataView(buf);
      if (dv.byteLength < 4 || dv.getUint16(0) !== 0xffd8) return {};
      var off = 2;
      while (off + 4 <= dv.byteLength) {
        if (dv.getUint8(off) !== 0xff) break;
        var marker = dv.getUint16(off);
        var size = dv.getUint16(off + 2);
        if (marker === 0xffe1 && off + 10 <= dv.byteLength &&
            dv.getUint32(off + 4) === 0x45786966) {       // 'Exif'
          return parseTiff(dv, off + 10);
        }
        if (marker === 0xffda || size < 2) break;         // start of scan
        off += 2 + size;
      }
      return {};
    } catch (e) {
      return {};
    }
  }

  // 'YYYY:MM:DD HH:MM:SS' -> 'YYYY-MM-DD'
  function exifDate(raw) {
    var m = /^(\d{4}):(\d{2}):(\d{2})/.exec(raw || '');
    return m ? m[1] + '-' + m[2] + '-' + m[3] : null;
  }

  var drop = document.getElementById('drop');
  var input = document.getElementById('files');
  var list = document.getElementById('staged');
  var publish = document.getElementById('publish');
  var status = document.getElementById('status');
  var staged = [];

  function say(msg, isErr) {
    status.textContent = msg || '';
    status.className = 'status eyebrow' + (isErr ? ' err' : '');
  }

  function todayLocal() {
    var d = new Date(), p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function sync() {
    publish.disabled = staged.length === 0;
    publish.textContent = staged.length
      ? 'Publish ' + staged.length + (staged.length === 1 ? ' spot' : ' spots')
      : 'Publish';
  }

  drop.addEventListener('click', function () { input.click(); });
  drop.addEventListener('dragover', function (e) {
    e.preventDefault(); drop.classList.add('over');
  });
  drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
  drop.addEventListener('drop', function (e) {
    e.preventDefault(); drop.classList.remove('over');
    addFiles(e.dataTransfer.files);
  });
  input.addEventListener('change', function () {
    addFiles(input.files);
    input.value = '';
  });

  async function addFiles(fileList) {
    // Snapshot first: input.files is a LIVE FileList, and the change handler
    // clears input.value the moment this function yields at its first await.
    // Iterating the original would silently drop every file after the first.
    var files = Array.prototype.slice.call(fileList);

    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      if (f.type && f.type.indexOf('image/') !== 0) continue;
      var item = { file: f, url: URL.createObjectURL(f) };

      var ex = await readExif(f);
      item.lat = ex.lat;
      item.lon = ex.lon;
      // When the photo knows when it was taken, trust it over "today" —
      // photos often get posted a day or two after the spot.
      item.exifDate = exifDate(ex.dateRaw);
      item.date0 = item.exifDate || todayLocal();

      staged.push(item);
      renderRow(item);
    }
    sync();
  }

  function renderRow(item) {
    var row = document.createElement('div');
    row.className = 'row';
    // Static template — the filename is never interpolated into HTML.
    row.innerHTML =
      '<img class="row-thumb" alt="">' +
      '<div class="row-body">' +
        '<label class="eyebrow">Caption</label>' +
        '<textarea rows="2" placeholder="Yellow Lamborghini Urus"></textarea>' +
        '<div class="row-actions">' +
          '<input type="date">' +
          '<button type="button" class="btn btn-sm js-remove">Remove</button>' +
        '</div>' +
        '<p class="eyebrow js-note" style="margin:10px 0 0"></p>' +
      '</div>';

    row.querySelector('.row-thumb').src = item.url;
    item.cap = row.querySelector('textarea');
    item.date = row.querySelector('input[type=date]');
    item.date.value = item.date0;
    item.row = row;

    // Tell the admin what came off the photo, so an odd date isn't a mystery.
    var found = [];
    if (item.exifDate) found.push('date');
    if (item.lat !== undefined && item.lat !== null) found.push('location');
    row.querySelector('.js-note').textContent = found.length
      ? 'Read from photo: ' + found.join(' and ')
      : 'No date or location in this photo';

    row.querySelector('.js-remove').addEventListener('click', function () {
      URL.revokeObjectURL(item.url);
      staged = staged.filter(function (s) { return s !== item; });
      row.remove();
      sync();
    });

    list.appendChild(row);
  }

  /**
   * createImageBitmap honours EXIF orientation with imageOrientation:
   * 'from-image', which matters because phone photos are almost always
   * stored rotated. The <img> path is a fallback for older browsers.
   */
  function decode(file) {
    if (self.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' })
        .catch(function () { return decodeViaImg(file); });
    }
    return decodeViaImg(file);
  }

  function decodeViaImg(file) {
    return new Promise(function (res, rej) {
      var img = new Image();
      var url = URL.createObjectURL(file);
      img.onload = function () { URL.revokeObjectURL(url); res(img); };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        rej(new Error('this browser cannot read that image format'));
      };
      img.src = url;
    });
  }

  function resize(src, max, quality) {
    var sw = src.width, sh = src.height;
    var scale = Math.min(1, max / Math.max(sw, sh));
    var w = Math.max(1, Math.round(sw * scale));
    var h = Math.max(1, Math.round(sh * scale));
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    var ctx = c.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, w, h);
    return new Promise(function (res, rej) {
      c.toBlob(function (b) {
        b ? res({ blob: b, w: w, h: h }) : rej(new Error('could not encode JPEG'));
      }, 'image/jpeg', quality);
    });
  }

  publish.addEventListener('click', async function () {
    if (!staged.length) return;
    publish.disabled = true;

    var batch = staged.slice();
    var ok = 0, failed = 0;

    for (var i = 0; i < batch.length; i++) {
      var item = batch[i];
      say('Uploading ' + (i + 1) + ' of ' + batch.length + '…');
      try {
        var bmp = await decode(item.file);
        var full = await resize(bmp, MAX_FULL, Q_FULL);
        var feed = await resize(bmp, MAX_FEED, Q_FEED);
        if (bmp.close) bmp.close();

        var fd = new FormData();
        fd.append('full', full.blob, 'full.jpg');
        fd.append('feed', feed.blob, 'feed.jpg');
        fd.append('width', String(feed.w));
        fd.append('height', String(feed.h));
        fd.append('caption', item.cap.value.trim());
        fd.append('date', item.date.value);
        // Rounded to ~1km before leaving the device. The server uses these
        // once to look up a place name and never stores them.
        if (item.lat !== undefined && item.lat !== null) {
          fd.append('lat', item.lat.toFixed(2));
          fd.append('lon', item.lon.toFixed(2));
        }

        var r = await fetch('/admin/upload', { method: 'POST', body: fd });
        if (!r.ok) throw new Error((await r.text()) || ('HTTP ' + r.status));

        ok++;
        URL.revokeObjectURL(item.url);
        item.row.remove();
        staged = staged.filter(function (s) { return s !== item; });
      } catch (err) {
        failed++;
        say((item.file.name || 'That photo') + ' failed — ' + err.message, true);
      }
    }

    sync();
    if (failed === 0) {
      location.reload();
    } else if (ok > 0) {
      say(ok + ' published, ' + failed + ' failed. Failed photos are still listed above.', true);
    }
  });

  // Deletes are irreversible, so make them deliberate.
  document.querySelectorAll('form[data-confirm]').forEach(function (f) {
    f.addEventListener('submit', function (e) {
      if (!confirm(f.getAttribute('data-confirm'))) e.preventDefault();
    });
  });

  sync();
})();
`;
